import assert from 'node:assert/strict'
import { after, before, beforeEach, describe, test } from 'node:test'
import { drizzle } from 'drizzle-orm/node-postgres'
import { organizationLinks, personalLinks, type LinkAction } from '../../src/lib/link-access.ts'
import { links } from '../../src/lib/schema.ts'
import {
  callServerFn, client, createApiKey, createUser, mcpClient, migrate, pool, query,
  resetDb, sessionCookie, skip, startApp, type App,
} from './harness.ts'

describe('workspace isolation', { skip }, () => {
  const db = drizzle(pool)
  let app: App
  let member: string
  before(async () => {
    migrate()
    app = await startApp()
  })
  after(async () => {
    await app?.stop()
    await pool.end()
  })
  beforeEach(async () => {
    await resetDb()
    member = await createUser()
    await query("insert into organizations values ('a', 'Alpha'), ('b', 'Beta')")
    await query(`insert into teams (organization_id, id, name) values
      ('a', 'docs', 'Docs'), ('a', 'ops', 'Ops'), ('b', 'docs', 'Docs')`)
    await query(`insert into memberships (organization_id, user_id, role)
      values ('a', $1, 'member'), ('b', $1, 'member')`, [member])
    await query(`insert into team_members (organization_id, team_id, user_id, role) values
      ('a', 'docs', $1, 'editor'), ('a', 'ops', $1, 'viewer'), ('b', 'docs', $1, 'lead')`, [member])
    await query(`insert into links (id, organization_id, team_id, code, url) values
      ('alpha', 'a', 'docs', 'alpha', 'https://private.example/a'),
      ('ops', 'a', 'ops', 'ops', 'https://private.example/ops'),
      ('beta', 'b', 'docs', 'beta', 'https://private.example/b')`)
    await query("insert into clicks (id, link_id) values ('visit', 'alpha')")
  })

  test('membership and team permissions are checked in the selected workspace on each query', async () => {
    const list = async (org: string, action: LinkAction, actor = { id: member, role: 'user' }) =>
      (await db.select({ id: links.id }).from(links).where(organizationLinks(actor, org, action))).map(row => row.id)
    for (const action of ['view', 'edit'] as const) {
      assert.deepEqual(await list('a', action), ['alpha'])
      assert.deepEqual(await list('b', action), ['beta'])
    }
    for (const action of ['stats', 'export', 'log', 'delete', 'transfer'] as const) {
      assert.deepEqual(await list('a', action), [], action)
    }
    assert.deepEqual(await list('a', 'view', { id: await createUser(), role: 'admin' }), [])
    await query("update memberships set suspended_at = now() where organization_id = 'a'")
    assert.deepEqual(await list('a', 'edit'), [])
    assert.deepEqual(await list('b', 'view'), ['beta'])
    await query("update memberships set expires_at = now() - interval '1 minute' where organization_id = 'b'")
    assert.deepEqual(await list('b', 'view'), [])
  })

  test('personal policy preserves granted guest reads and denies writes', async () => {
    const demo = await createUser()
    await query('insert into guest_access (guest_id, owner_id) values ($1, $2)', [demo, member])
    await query("insert into links (id, code, user_id, url) values ('own', 'own', $1, 'https://example.com')", [member])
    const reads = ['view', 'stats', 'log', 'export']
    const edits = [...reads, 'edit', 'delete']
    const all = [...edits, 'transfer'] as LinkAction[]
    for (const [id, role, allowed] of [
      [member, 'user', edits], [demo, 'guest', reads], [demo, 'user', []],
      [demo, 'admin', all], [member, 'unknown', []],
    ] as const) {
      for (const action of all) {
        const rows = await db.select({ id: links.id }).from(links).where(personalLinks({ id, role }, action))
        assert.deepEqual(rows, (allowed as readonly string[]).includes(action) ? [{ id: 'own' }] : [], role + '/' + action)
      }
    }
  })

  test('the database rejects mixed ownership, missing owners and cross-workspace team references', async () => {
    await assert.rejects(query("update links set user_id = $1 where id = 'alpha'", [member]), { code: '23514' })
    await assert.rejects(query("update links set organization_id = null, team_id = null where id = 'alpha'"), { code: '23514' })
    await assert.rejects(query("update links set team_id = 'ops' where id = 'beta'"), { code: '23503' })
    await query('delete from "user" where id = $1', [member])
    assert.equal((await query('select id from links')).length, 3)
  })

  test('legacy admin credentials cannot list, aggregate, export or change organization links', async () => {
    const admin = await createUser({ role: 'admin', twoFactorEnabled: true })
    const key = await createApiKey(admin)
    const api = client(app, key)
    assert.deepEqual((await api.list()).body.links, [])
    assert.equal((await api.get('alpha')).status, 404)
    assert.equal((await api.stats('alpha')).status, 404)
    assert.equal((await api.update('alpha', { title: 'changed' })).status, 404)
    assert.equal((await api.remove('alpha')).status, 404)
    const mcp = mcpClient(app, key)
    const overview = await mcp.call('get_analytics_overview')
    assert.equal(overview.linkCount, 0)
    assert.equal(overview.clicks30d, 0)
    assert.deepEqual(overview.topLinks, [])
    assert.equal((await mcp.call('get_link', { link: 'alpha' })).isError, true)
    const cookie = await sessionCookie(app, admin)
    for (const name of ['listLinks', 'getOverview']) {
      const result = await callServerFn(app, name, {}, cookie, 'GET')
      assert.equal(result.status, 200, result.body)
      assert.doesNotMatch(result.body, /alpha|beta|private\.example/)
    }
    for (const path of ['/api/links/alpha/clicks', '/api/qr/alpha']) {
      assert.equal((await fetch(app.baseUrl + path, { headers: { cookie } })).status, 404)
    }
    const personal = await api.create({ code: 'personal', url: 'https://example.com' })
    assert.equal('organizationId' in personal.body, false)
    assert.equal('teamId' in personal.body, false)
    const ids = ['alpha', 'beta', personal.body.id]
    for (const [name, data] of [
      ['bulkUpdateLinks', { ids, status: 'paused' }],
      ['bulkDeleteLinks', { ids }],
      ['importLinks', { rows: [{ code: 'alpha', url: 'https://changed.example' }], conflict: 'replace' }],
    ] as const) {
      const result = await callServerFn(app, name, data, cookie)
      assert.equal(result.status, 200, result.body)
    }
    assert.equal((await api.get(personal.body.id)).status, 404)
    assert.deepEqual(await query("select code, status, url from links where id in ('alpha','beta') order by code"), [
      { code: 'alpha', status: 'active', url: 'https://private.example/a' },
      { code: 'beta', status: 'active', url: 'https://private.example/b' },
    ])
  })

  test('organization redirects fail closed before fallback, password, counters and visit logging', async () => {
    await query("update links set status = 'paused', expired_redirect_url = 'https://private.example/fallback' where id = 'beta'")
    for (const code of ['alpha', 'beta']) {
      for (const method of ['GET', 'POST']) {
        const res = await fetch(app.baseUrl + '/' + code, { method, redirect: 'manual' })
        assert.equal(res.status, 404)
        assert.equal(res.headers.get('location'), null)
        assert.doesNotMatch(await res.text(), /private\.example/)
      }
    }
    assert.deepEqual(await query('select id from clicks'), [{ id: 'visit' }])
    assert.deepEqual(await query('select id from links where click_count > 0'), [])
  })
})
