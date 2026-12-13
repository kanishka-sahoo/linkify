import assert from 'node:assert/strict'
import { after, before, beforeEach, describe, test } from 'node:test'
import {
  callServerFn,
  client,
  createApiKey,
  createUser,
  mcpClient,
  migrate,
  pool,
  query,
  resetDb,
  sessionCookie,
  skip,
  startApp,
  type App,
} from './harness.ts'

describe('workspace collaboration', { skip }, () => {
  let app: App
  let owner: string
  let org: string
  before(async () => {
    migrate()
    app = await startApp()
  })
  after(async () => {
    await app?.stop()
    await pool.end()
  })
  const request = async (uid: string, data: Record<string, string>, status = 200) => {
    const cookie = await sessionCookie(app, uid)
    const input = { org, ...data }
    const res = await fetch(app.baseUrl + '/api/workspace' + (data.action ? '' : '?' + new URLSearchParams(input)), {
      headers: { cookie, origin: app.baseUrl, 'content-type': 'application/json' },
      ...(data.action ? { method: 'POST', body: JSON.stringify(input) } : {}),
    })
    const body = await res.json()
    assert.equal(res.status, status, JSON.stringify({ data, body }))
    return body
  }
  async function invite(role = 'member') {
    const id = await createUser()
    const { token } = await request(owner, { action: 'invite', email: id + '@test.local', role })
    await request(id, { action: 'accept', token })
    await request(id, { action: 'accept', token }, 403)
    return id
  }
  beforeEach(async () => {
    await resetDb()
    owner = await createUser({ twoFactorEnabled: true })
    org = (await request(owner, { org: '', action: 'createOrg', name: 'Operations' })).org
  })
  test('directory, team editing, expiring guest access and offboarding', async () => {
    const editor = await invite(),
      guest = await invite('guest')
    await request(owner, { action: 'settings', directory: 'on', analytics: 'on', integrations: 'on' })
    await request(owner, { action: 'team', name: 'Engineering' })
    const team = (await request(owner, {})).groups[0].id
    await request(owner, { action: 'teamMember', user: owner, team, role: 'lead' })
    await request(owner, { action: 'teamMember', user: editor, team, role: 'editor' })
    const { id } = await request(owner, { action: 'create', url: 'https://example.com/oncall', code: 'oncall' })
    await request(owner, { action: 'assign', team, id })
    await request(owner, { action: 'audience', audience: 'members', listed: 'on', id })
    assert.equal((await request(editor, {})).list.length, 1)
    assert.deepEqual((await request(guest, {})).list, [])
    await request(editor, { action: 'edit', id, url: 'https://example.com/now', title: 'On call', status: 'active' })
    await request(editor, { action: 'audience', id, audience: 'public', confirm: 'yes' }, 403)
    const visit = async (uid?: string) =>
      fetch(app.baseUrl + '/oncall', {
        redirect: 'manual',
        headers: uid ? { cookie: await sessionCookie(app, uid) } : {},
      })
    assert.match((await visit()).headers.get('location')!, /^\/login/)
    assert.equal((await visit(editor)).headers.get('location'), 'https://example.com/now')
    assert.equal((await visit(guest)).status, 404)
    await request(owner, { action: 'grant', id, permission: 'open', recipient: guest }, 403)
    await request(owner, {
      action: 'grant',
      id,
      permission: 'open',
      recipient: guest,
      expires: new Date(Date.now() + 3600000).toISOString(),
    })
    assert.equal((await visit(guest)).status, 302)
    assert.equal((await request(guest, { id })).detail.url, null)
    await query("update link_grants set expires_at=now()-interval '1 minute'")
    assert.equal((await visit(guest)).status, 404)
    const cookie = await sessionCookie(app, editor)
    const issued = await callServerFn(
      app,
      'createApiKey',
      { organizationId: org, name: 'Scoped integration', scopes: ['links:read', 'stats:read'] },
      cookie,
    )
    const key = issued.body.match(/lk_[0-9a-f]{48}/)?.[0]
    assert.ok(key)
    const qr = await fetch(app.baseUrl + '/api/qr/oncall?org=' + org, { headers: { cookie } })
    assert.equal(qr.headers.get('content-type'), 'image/png')
    const csv = () => fetch(app.baseUrl + '/api/links/oncall/clicks?org=' + org, { headers: { cookie } })
    assert.equal((await csv()).status, 404)
    await request(owner, { action: 'grant', id, permission: 'export', recipient: editor })
    assert.equal((await csv()).status, 404)
    await request(owner, { action: 'grant', id, permission: 'log', recipient: editor })
    assert.equal((await csv()).status, 200)
    const api = client(app, key)
    assert.equal((await api.get(id)).status, 200)
    assert.equal('clickCount' in (await api.get(id)).body, false)
    assert.equal((await api.stats(id)).status, 404)
    assert.equal((await mcpClient(app, key).call('get_link', { link: id })).id, id)
    await request(owner, { action: 'grant', id, permission: 'stats', recipient: editor })
    assert.equal((await api.stats(id)).status, 200)
    await request(owner, { action: 'remove', user: editor })
    assert.equal((await api.get(id)).status, 401)
    assert.equal((await visit(editor)).status, 404)
    assert.equal((await visit(owner)).status, 302)
    await request(owner, { action: 'member', user: owner, role: 'member' }, 409)
  })
  test('independent team and direct grants survive selective revocation and guard backup redirects', async () => {
    const member = await invite()
    const { id } = await request(owner, { action: 'create', url: 'https://example.com/start', code: 'secure' })
    await request(owner, { action: 'settings', directory: 'on', integrations: 'on' })
    await request(owner, { action: 'audience', audience: 'private', listed: 'on', id })
    await request(owner, { action: 'team', name: 'Docs' })
    const team = (await request(owner, {})).groups[0].id
    await request(owner, { action: 'teamMember', user: member, team, role: 'viewer' })
    await request(owner, { action: 'grant', id, recipient: 'team:' + team, permission: 'open' })
    await request(owner, { action: 'grant', id, recipient: member, permission: 'open' })
    await request(owner, { action: 'monitor', id, backup: 'https://example.com/recovery' })
    await request(owner, { action: 'switch', id })
    const { detail } = await request(owner, { id })
    const grant = detail.grants.find((g) => g.userId === member).id
    const preview = await request(owner, { action: 'previewRevoke', id, grant })
    assert.deepEqual(preview.affected[0].remaining, ['open'])
    await request(owner, { action: 'revoke', id, grant })
    const cookie = await sessionCookie(app, member)
    const open = () => fetch(app.baseUrl + '/secure', { headers: { cookie }, redirect: 'manual' })
    assert.equal((await open()).headers.get('location'), 'https://example.com/recovery')
    assert.deepEqual(await query('select id from clicks'), [])
    assert.equal((await query('select click_count from links where id=$1', [id]))[0].click_count, 0)
    await request(owner, { action: 'teamMember', user: member, team, role: 'remove' })
    assert.equal((await open()).status, 404)
    assert.equal((await request(member, {})).list.length, 0)
    await request(owner, { action: 'audience', id, audience: 'public' }, 403)
    await request(owner, { action: 'audience', id, audience: 'public', confirm: 'yes' })
    assert.equal((await fetch(app.baseUrl + '/secure', { redirect: 'manual' })).status, 302)
  })

  test('invitations bind to one account and MFA protects privileged roles', async () => {
    const uid = await createUser()
    await request(uid, { org: '', action: 'createOrg', name: 'Test' }, 403)
    const { token } = await request(owner, { action: 'invite', role: 'member', email: uid + '@test.local' })
    await request(owner, { action: 'accept', token }, 403)
    await request(uid, { action: 'accept', token })
    await request(owner, { action: 'member', user: uid, role: 'admin' }, 403)
    await request(uid, { action: 'settings' }, 403)
    await request(owner, { action: 'suspend', user: uid })
    await request(uid, {}, 403)
    await request(owner, { action: 'resume', user: uid })
    assert.equal((await request(uid, {})).current.role, 'member')
    await assert.rejects(query('update "user" set deactivated_at=now() where id=$1', [owner]), { code: 'P0001' })
  })

  test('personal revisions, placements, exports and reviewed transfer', async () => {
    const api = client(app, await createApiKey(owner))
    const {
      body: { id },
    } = await api.create({ code: 'docs', url: 'https://example.com/v1' })
    await api.update(id, { url: 'https://example.com/v2', privacyEnabled: true })
    const personal = { org: '', id }
    const { detail } = await request(owner, personal)
    assert.equal(detail.history.length, 2)
    await request(owner, { ...personal, action: 'restore', revision: '1', base: '2' })
    assert.equal((await api.get(id)).body.url, 'https://example.com/v1')
    assert.equal((await api.get(id)).body.privacyEnabled, true)
    await request(owner, { ...personal, action: 'restore', revision: '1', base: '2' }, 403)
    await request(owner, { ...personal, action: 'placement', owner: 'Ops', label: 'Brochure', quantity: '500' })
    assert.match((await request(owner, { org: '', action: 'export', format: 'nginx' })).config, /example.com\/v1/)
    const { counts } = await request(owner, { action: 'previewTransfer', id })
    assert.equal(Number(counts.placements), 1)
    await request(owner, { action: 'transfer', id, revision: String(counts.revision) })
    assert.equal((await api.get(id)).status, 404)
    assert.equal((await request(owner, { id })).detail.history.length, 1)
  })
  test('monitoring blocks nonpublic endpoints, requires repeated failures and keeps an incident trail', async () => {
    const api = client(app, await createApiKey(owner))
    const {
      body: { id },
    } = await api.create({ code: 'job', url: 'http://127.0.0.1' })
    const personal = { org: '', id }
    await request(owner, { ...personal, action: 'monitor', autoReturn: 'on' })
    for (let i = 0; i < 3; i++) await request(owner, { ...personal, action: 'check' })
    const { detail } = await request(owner, personal)
    assert.equal(detail.monitor.failures, 3)
    assert.equal(detail.incidents[0].kind, 'outage')
    const cron = await fetch(app.baseUrl + '/api/internal/monitor', {
      headers: { authorization: 'Bearer ' + app.cronSecret },
    })
    assert.equal(cron.status, 200)
  })
})
