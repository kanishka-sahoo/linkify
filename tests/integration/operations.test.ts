import assert from 'node:assert/strict'
import { after, before, beforeEach, describe, test } from 'node:test'
import {
  createUser,
  createApiKey,
  mcpClient,
  migrate,
  pool,
  query,
  resetDb,
  sessionCookie,
  skip,
  startApp,
  type App,
  setPassword,
  signIn,
} from './harness.ts'

describe('Operations', { skip }, () => {
  let app: App, uid: string, cookie: string
  const token = 'only-for-local-testing-0123456789'
  before(async () => {
    migrate()
    app = await startApp({
      SCIM_ORG_ID: 'org',
      SCIM_TOKEN: token,
      OIDC_ISSUER: 'http://127.0.0.1:1',
      OIDC_CLIENT_ID: 'test',
      OIDC_CLIENT_SECRET: 'test',
      OIDC_JWKS_URL: 'http://127.0.0.1:1/keys',
    })
  })
  after(async () => {
    await app?.stop()
    await pool.end()
  })
  beforeEach(async () => {
    await resetDb()
    uid = await createUser({ twoFactorEnabled: true })
    cookie = await sessionCookie(app, uid)
    await query("insert into organizations(id,name) values('org','Test')")
    await query("insert into memberships(organization_id,user_id,role) values('org',$1,'owner')", [uid])
  })
  async function op(action: string, input: object = {}, status = 200, headers: Record<string, string> = { cookie }) {
    const r = await fetch(app.baseUrl + '/api/operations', {
      method: 'POST',
      headers: { ...headers, origin: app.baseUrl, 'content-type': 'application/json' },
      body: JSON.stringify({ action, ...input }),
    })
    const result = await r.json()
    assert.equal(r.status, status, JSON.stringify(result))
    return result
  }
  test('read-only predictions, idempotent deploy, drift and atomic ten-link rollback', async () => {
    const manifest =
      'version: 1\nlinks:\n' +
      Array.from(
        { length: 10 },
        (_, i) => '  doc' + i + ': {url: https://example.org/a, rules: [{device: mobile, url: https://example.org/m}]}',
      ).join('\n')
    const reader = { authorization: 'Bearer ' + (await createApiKey(uid, { scopes: ['links:read'] })) }
    await op('simulate', { manifest, context: false }, 400, reader)
    const preview = await op('simulate', { manifest, context: { device: 'mobile' } }, 200, reader)
    assert.equal(preview.previews[0].url, 'https://example.org/m')
    assert.equal((await query('select from change_sets')).length, 0)
    await op('plan', { manifest }, 403, reader)
    const { id } = await op('plan', { manifest })
    assert.equal((await op('apply', { id })).affected, 10)
    assert.equal((await op('plan', { manifest })).changes.length, 0)
    await query(
      "insert into placements(id,link_id,label,owner,quantity) select 'print',id,'Book','Test',100 from links where code='doc1'",
    )
    const next = manifest.replaceAll('/a', '/b')
    const draft = await op('plan', { manifest: next })
    assert.equal(draft.dependencies.find((l: { code: string }) => l.code === 'doc1').placements[0].quantity, 100)
    assert.equal((await op('apply', { id: draft.id })).affected, 10)
    assert.equal((await op('rollback', { id: draft.id })).affected, 10)
    const stale = await op('plan', { manifest: next })
    await query("update links set title='Edited' where code='doc9'")
    await op('apply', { id: stale.id }, 409)
    assert.equal((await query("select from links where url='https://example.org/a' and click_count=0")).length, 10)
    const redirect = await fetch(app.baseUrl + '/doc1', {
      redirect: 'manual',
      headers: { 'user-agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Mobile/15E148' },
    })
    assert.equal(redirect.headers.get('location'), 'https://example.org/m')
  })
  test('resume, deduplicate and block a demoted operator', async () => {
    await query(
      `insert into "user"(id,name,email) select i::text,'Test',i||'@example.org' from generate_series(1,101) i`,
    )
    const org = 'org'
    const csv =
      'email,action,role\n' +
      Array.from({ length: 101 }, (_, i) => i + 1 + '@example.org,invite,member').join('\n') +
      '\n1@example.org,invite,member'
    const { id, duplicates } = await op('import', { org, csv })
    assert.equal(duplicates, 1)
    for (const action of ['start', 'step', 'pause', 'start', 'step']) await op(action, { org, id })
    assert.equal((await query('select from invitations')).length, 50)
    const second = await createUser({ twoFactorEnabled: true })
    await query("insert into memberships(organization_id,user_id,role) values('org',$1,'owner')", [second])
    await query("update memberships set role='member' where user_id=$1", [uid])
    await op('step', { org, id }, 403)
    const run = await fetch(app.baseUrl + '/api/internal/monitor', {
      headers: { authorization: 'Bearer ' + app.cronSecret },
    })
    assert.equal(run.status, 200)
    assert.equal((await query('select state from operations'))[0].state, 'blocked')
    assert.equal((await query('select from invitations')).length, 50)
  })
  test('SCIM group mapping, immediate suspension and local recovery during outage', async () => {
    async function scim(path: string, method: string, body: object, status = 200) {
      const r = await fetch(app.baseUrl + '/api/scim/v2/' + path, {
        method,
        headers: { authorization: 'Bearer ' + token, 'content-type': 'application/scim+json' },
        body: JSON.stringify(body),
      })
      const data = await r.json()
      assert.equal(r.status, status, JSON.stringify(data))
      return data
    }
    await query('update organizations set identity=false')
    await scim('Users','POST',{externalId:'unique',userName:'new@example.org'},403)
    await query('update organizations set identity=true')
    const person = await scim('Users', 'POST', { externalId: 'unique', userName: 'new@example.org' }, 201)
    const group = await scim('Groups', 'POST', { displayName: 'Sales', members: [{ value: person.id }] }, 201)
    assert.equal(group.members[0].value, person.id)
    const headers = { cookie: await sessionCookie(app, person.id) }
    await op('overview', { org: 'org' }, 200, headers)
    await scim('Users/' + person.id, 'PATCH', { Operations: [{ op: 'replace', path: 'active', value: false }] })
    await op('overview', { org: 'org' }, 403, headers)
    const local = await createUser()
    await setPassword(local, 'Local-password-2026')
    assert.match(await signIn(app, local + '@test.local', 'Local-password-2026'), /session_token/)
  })

  test('private access requests, role grants, reviews, one-shot notifications and audit export', async () => {
    const member = await createUser()
    const headers = { cookie: await sessionCookie(app, member) }
    const org = 'org'
    await query("insert into memberships(organization_id,user_id,role) values('org',$1,'member')", [member])
    await query(
      "insert into links(id,organization_id,steward_id,code,url,expires_at) values('guide','org',$1,'guide','https://example.org/',now()+interval '1 day')",
      [uid],
    )
    await op('request', { org, code: 'guide', reason: 'Read onboarding notes' }, 200, headers)
    const { requests } = await op('overview', { org })
    const id = requests[0].id
    await op('approve', { org, id }, 403, headers)
    await op('approve', { org, id })
    const { reviews } = await op('overview', { org })
    await op('review', { org, id: reviews[0].id })
    await op('role', { org, name: 'Maintainer', permissions: 'view,edit,open' })
    const role = (await query('select id from custom_roles'))[0]
    const grant = await fetch(app.baseUrl + '/api/workspace', {
      method: 'POST',
      headers: { cookie, origin: app.baseUrl, 'content-type': 'application/json' },
      body: JSON.stringify({ org, id: 'guide', action: 'grant', recipient: member, permission: 'role:' + role.id }),
    })
    assert.equal(grant.status, 200, await grant.text())
    await op('inspect', { org, id: 'guide' }, 200, headers)
    await op('watch', { org, id: 'guide', trigger: 'expiry', threshold: 2 })
    for (let i = 0; i < 2; i++)
      await fetch(app.baseUrl + '/api/internal/monitor', { headers: { authorization: 'Bearer ' + app.cronSecret } })
    assert.equal((await query("select id from link_events where kind='expiry'")).length, 1)
    await op('audit', { org }, 403, headers)
    assert.ok((await op('audit', { org })).some((r: { action: string }) => r.action === 'operations.review'))
  })
  test('protected changes require distinct, current managers and unmodified schedules', async () => {
    const org = 'org',
      reviewer = await createUser(),
      outsider = await createUser()
    await query("insert into memberships(organization_id,user_id,role) values('org',$1,'member'),('org',$2,'member')", [
      reviewer,
      outsider,
    ])
    await query(
      "insert into links(id,code,organization_id,steward_id,url) values('a','guide','org',$1,'https://example.org/a'),('b','docs','org',$1,'https://example.org/b')",
      [uid],
    )
    await query(
      "insert into link_grants(id,link_id,user_id,organization_id,permission,granted_by) select id,id,$1,'org','manage',$2 from links",
      [reviewer, uid],
    )
    await op('policy', { org, policy: 'all', retention: '30' })
    await assert.rejects(query("update links set url='https://example.org/blocked' where id='a'"), /Protected/)
    await assert.rejects(query("delete from links where id='b'"), /Protected/)
    const edits = ['a', 'b'].map((id) => ({ id, url: 'https://example.com/' + id }))
    const { id } = await op('plan', { org, edits })
    await op('sign', { org, id }, 403)
    await op('apply', { org, id }, 409)
    const headers = { cookie: await sessionCookie(app, reviewer) }
    await op('draft', { org, id }, 400, { cookie: await sessionCookie(app, outsider) })
    const preview = await op('draft', { org, id }, 200, headers)
    assert.equal(preview.previews.length, 2)
    await op('sign', { org, id, stamp: preview.stamp }, 200, headers)
    await op('reschedule', { org, id, schedule: new Date(Date.now() + 60000).toISOString() })
    assert.equal((await query('select reviewer from change_sets'))[0].reviewer, null)
    await op('sign', { org, id, stamp: preview.stamp }, 403, headers)
    await op('reschedule', { org, id })
    await op('apply', { org, id }, 409)
    await op('sign', { org, id, stamp: preview.stamp }, 200, headers)
    await query("delete from link_grants where id='b'")
    await op('apply', { org, id }, 409)
    await query(
      "insert into link_grants(id,link_id,user_id,organization_id,permission,granted_by) values('b','b',$1,'org','manage',$2)",
      [reviewer, uid],
    )
    assert.equal((await op('apply', { org, id }, 200, headers)).affected, 2)
    assert.equal((await op('rollback', { org, id }, 200, headers)).affected, 2)
    assert.equal((await query('select from clicks')).length, 0)
  })
  test('cleanup applies per-record limits and preserves the current revision', async () => {
    await query(
      "insert into links(id,code,organization_id,steward_id,url) values('l','guide','org',$1,'https://example.org/a')",
      [uid],
    )
    await query("update links set url='https://example.org/b'")
    await query("update link_revisions set created_at=now()-interval '10 days'")
    await query(
      "insert into link_events(id,link_id,kind,created_at) values('incident','l','outage',now()-interval '10 days')",
    )
    await op('policy', { org: 'org', policy: 'standard', retention: '30', incidents: '-1' }, 400)
    await op('policy', { org: 'org', policy: 'standard', retention: '30', revisions: '5', incidents: '15' })
    const response = await fetch(app.baseUrl + '/api/internal/cleanup', {
      headers: { authorization: 'Bearer ' + app.cronSecret },
    })
    assert.equal(response.status, 200)
    assert.deepEqual(await query('select revision from link_revisions'), [{ revision: 2 }])
    assert.equal((await query("select from link_events where id='incident'")).length, 1)
  })
  test('public policy reviews a publication and restores the original audience on rollback', async () => {
    const reviewer = await createUser()
    await query("insert into memberships(organization_id,user_id,role) values('org',$1,'member')", [reviewer])
    await query(
      "insert into links(id,code,organization_id,steward_id,url,audience) values('l','guide','org',$1,'https://example.org','private')",
      [uid],
    )
    await query(
      "insert into link_grants(id,link_id,user_id,organization_id,permission,granted_by) values('g','l',$1,'org','manage',$2)",
      [reviewer, uid],
    )
    await op('policy', { org: 'org', policy: 'public', retention: '0' })
    await assert.rejects(query("update links set audience='public' where id='l'"), /Protected/)
    const r = await fetch(app.baseUrl + '/api/workspace', {
      method: 'POST',
      headers: { origin: app.baseUrl, cookie, 'content-type': 'application/json' },
      body: JSON.stringify({ org: 'org', id: 'l', action: 'audience', audience: 'public', confirm: 'yes' }),
    })
    const { proposal: id } = await r.json()
    assert.ok(id)
    const input = { org: 'org', id },
      headers = { cookie: await sessionCookie(app, reviewer) }
    await op('apply', input, 409)
    const { stamp } = await op('draft', input, 200, headers)
    await op('sign', { ...input, stamp }, 200, headers)
    await op('apply', input)
    assert.equal((await query('select audience from links'))[0].audience, 'public')
    await op('rollback', input)
    assert.equal((await query('select audience from links'))[0].audience, 'private')
  })
  test('departure triggers a single actionable request even after immediate transfer', async () => {
    const departed = await createUser()
    await query("insert into memberships(organization_id,user_id,role) values('org',$1,'member')", [departed])
    await query(
      "insert into links(id,code,organization_id,steward_id,url) values('l','guide','org',$1,'https://example.org')",
      [departed],
    )
    await query(
      "insert into link_grants(id,link_id,user_id,organization_id,permission,granted_by) values('g','l',$1,'org','manage',$2)",
      [uid, uid],
    )
    await op('watch', { org: 'org', id: 'l', trigger: 'departure', effect: 'reassign', threshold: 1 })
    await query("update links set steward_id=$1,change_reason='Offboarding'", [uid])
    assert.equal((await query('select fire_flows() n'))[0].n, 1)
    assert.equal((await query('select fire_flows() n'))[0].n, 0)
    await query("update links set steward_id=$1,change_reason='assign'", [departed])
    assert.ok((await query("select delivered_at from link_events where kind like '%reassign'"))[0].delivered_at)
  })
  test('MCP preview is read only and a saved draft remains bound to its credential', async () => {
    await query("insert into links(id,code,user_id,url) values('link','guide',$1,'https://docs.example.org/a')", [uid])
    const mcp = mcpClient(app, await createApiKey(uid))
    const input = { from: 'docs.example.org', to: 'new.example.org' }
    const diff = await mcp.call('propose_migration', input)
    assert.equal(diff.changes[0].after.url, 'https://new.example.org/a')
    assert.equal((await query('select from change_sets')).length, 0)
    const approved = await mcp.call('propose_migration', { ...input, save: true })
    await op('apply', { id: approved.id })
    const reverse = await mcp.call('propose_rollback', { id: approved.id, save: true })
    assert.equal(reverse.changes[0].after.url, 'https://docs.example.org/a')
    await op('apply', { id: reverse.id })
    const draft = await mcp.call('propose_migration', { ...input, save: true })
    await query('delete from api_keys')
    await op('apply', { id: draft.id }, 409)
    assert.equal((await query('select revision from links'))[0].revision, 3)
  })
  test('scheduled publication and workflow retries deliver one reversible proposal', async () => {
    await query(
      "insert into links(id,code,user_id,url,expires_at) values('link','guide',$1,'https://example.org/a',now()+interval '2 days')",
      [uid],
    )
    const schedule = new Date(Date.now() + 1000).toISOString()
    const { id } = await op('plan', { edits: [{ id: 'link', url: 'https://example.org/b' }], schedule })
    await op('apply', { id }, 409)
    await query("update change_sets set scheduled_at=now()-interval '1 second'")
    assert.equal((await query('select publish_due() n'))[0].n, 1)
    assert.equal((await query('select publish_due() n'))[0].n, 0)
    const config = {
      id: 'link',
      trigger: 'expiry',
      threshold: 5,
      effect: 'propose',
      destination: 'https://example.org/c',
    }
    await op('dryRun', config)
    assert.equal((await query('select from automations')).length, 0)
    await op('watch', config)
    const workflow = (await op('overview')).flows[0]
    await Promise.all([op('flowReplay', { id: workflow.id }), op('flowReplay', { id: workflow.id })])
    assert.equal((await query('select from link_events')).length, 1)
    assert.equal((await query('select url from links'))[0].url, 'https://example.org/b')
    await op('apply', { id: workflow.id })
    assert.equal((await op('replay', { id: 'link', version: '1' })).previews[0].url, 'https://example.org/a')
  })
})
