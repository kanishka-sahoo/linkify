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
  test('main navigation preserves workspace scope and hides tools for workspace guests', async () => {
    const header = async (id: string, path: string) => {
      const response = await fetch(app.baseUrl + path, { headers: { cookie: await sessionCookie(app, id) } })
      assert.equal(response.status, 200)
      const html = await response.text()
      const main = html.match(/<nav aria-label="Main"[^>]*>([\s\S]*?)<\/nav>/)
      assert.ok(main)
      return main[1]
    }
    const personal = await header(owner, '/dashboard')
    assert.match(personal, /href="\/dashboard" aria-current="page"/)
    const workspace = '/dashboard/workspaces?org=' + org
    const tools = '/dashboard/tools?org=' + org
    const team = await header(owner, tools)
    assert.ok(team.includes('href="' + workspace + '"'))
    assert.ok(team.includes('href="' + tools + '" aria-current="page"'))
    const guest = await header(await invite('guest'), workspace)
    assert.ok(guest.includes('href="' + workspace + '"'))
    assert.doesNotMatch(guest, /dashboard\/tools/)
  })
  test('QR Studio is scoped, owner-enabled, and independent of shortcut settings', async () => {
    const member = await invite(),
      guest = await invite('guest')
    const toggle = { action: 'studioToggle', enable: 'on' }
    const load = { action: 'studioLoad' }
    await request(owner, load, 403)
    await request(member, toggle, 403)
    await request(owner, toggle)
    await request(guest, load, 403)
    await request(owner, { action: 'team', name: 'Print' })
    const team = (await request(owner, {})).groups[0].id
    await request(owner, { action: 'teamMember', user: member, team, role: 'viewer' })
    await request(owner, { action: 'teamTools', team, tools: 'on', studioPin: 'on' })
    assert.equal((await request(member, {})).studio.defaults.studio, true)
    await request(member, { action: 'preferences', studioPin: 'hide', operations: 'hide' })
    assert.equal((await request(member, {})).studio.defaults.studio, false)
    const { id } = await request(owner, { action: 'create', url: 'https://example.com/a', code: 'printme' })
    const place = {
      action: 'studioPlace',
      link: id,
      label: 'Office',
      owner: 'Ops',
      run: 'Run 1',
      quantity: '1',
      job: 'test00000000000000001',
    }
    await request(member, place, 403)
    await request(owner, place)
    const status = await request(owner, { features: 'on' })
    assert.equal(status.studio.counts.active, 1)
    assert.equal((await request(member, load)).inventory.length, 0)
    const url = app.baseUrl + '/q/' + place.job
    const anon = await fetch(url, { redirect: 'manual' })
    assert.equal(anon.status, 302)
    assert.equal(anon.headers.get('location'), '/login?redirect=' + encodeURIComponent('/q/' + place.job))
    const res = await fetch(url, { redirect: 'manual', headers: { cookie: await sessionCookie(app, owner) } })
    assert.equal(res.headers.get('location'), 'https://example.com/a')
    await request(owner, { action: 'settings' })
    assert.equal((await request(owner, load)).inventory[0].visits, null)
    await request(owner, { action: 'remove', user: member })
    await request(member, load, 403)
    await request(owner, { action: 'studioToggle' }, 403)
    await request(owner, { action: 'studioToggle', confirm: 'keep' })
    await request(owner, load, 403)
  })
  test('installation policy blocks new jobs and exports without removing quick downloads', async () => {
    org = ''
    const admin = await createUser({ role: 'admin', twoFactorEnabled: true })
    const cookie = await sessionCookie(app, admin)
    const account = await sessionCookie(app, owner)
    await query("insert into links(id,code,user_id,url) values('poster','poster',$1,'https://example.com')", [owner])
    await request(owner, { action: 'studioToggle', enable: 'on' })
    try {
      await callServerFn(app, 'setStudioPolicy', false, cookie)
      await request(owner, { action: 'studioCheck' }, 403)
      await callServerFn(app, 'setStudioPolicy', true, account)
      await request(owner, { action: 'studioLoad' }, 403)
      const png = await fetch(app.baseUrl + '/api/qr/poster', { headers: { cookie: account } })
      assert.equal(png.headers.get('content-type'), 'image/png')
      await callServerFn(app, 'setStudioPolicy', true, cookie)
      await request(owner, { action: 'studioCheck' })
    } finally {
      await query('delete from instance_options')
    }
  })
  test('placement URLs follow managed links, retain password checks and retire independently', async () => {
    org = ''
    const link = 'qr-link'
    await query("insert into links(id,code,user_id,url) values($1,'flyer',$2,'https://example.com/a')", [link, owner])
    await request(owner, { action: 'studioToggle', enable: 'on' })
    const job = 'qrjob0000000000000'
    const place = { action: 'studioPlace', link, label: 'Shop', owner: 'Alex', run: 'May', quantity: '60', job }
    await request(owner, place)
    await request(owner, place)
    const inventory = async () => (await request(owner, { action: 'studioLoad' })).inventory
    assert.equal((await inventory()).length, 1)
    const hit = () => fetch(app.baseUrl + '/q/' + job, { redirect: 'manual' })
    assert.equal((await hit()).headers.get('location'), 'https://example.com/a')
    await fetch(app.baseUrl + '/flyer', { redirect: 'manual' })
    const p = (await inventory())[0]
    assert.equal(p.visits, 1)
    assert.equal(p.ordinary, 1)
    await query("update links set code='flyer2',url='https://example.com/b' where id=$1", [link])
    assert.equal((await inventory())[0].changed, true)
    await request(owner, { action: 'studioVerify', resource: job, link })
    assert.equal((await inventory())[0].changed, false)
    await request(owner, { action: 'studioToggle', confirm: 'keep' })
    assert.equal((await hit()).headers.get('location'), 'https://example.com/b')
    await query("update links set password_hash='protected' where id=$1", [link])
    assert.match(await (await hit()).text(), /password/i)
    await request(owner, { action: 'studioToggle', enable: 'on' })
    await request(owner, { action: 'studioRetire', resource: job, link })
    assert.equal((await hit()).status, 404)
    assert.ok(
      (await query("select event_id from resource_events where resource_id=$1 and kind='resource.used'", [job])).length,
    )
  })
  test('starting small, enabling hierarchy, and changing reporting lines never grants link access', async () => {
    const previous = org
    await request(owner, { action: 'team', name: 'External' })
    const foreign = (await request(owner, {})).groups[0].id
    org = (await request(owner, { action: 'startTeam', name: 'Design' })).org
    const first = await request(owner, {})
    assert.equal(first.groups.length, 1)
    const team = first.groups[0].id
    assert.equal(first.current.multiple, false)
    assert.equal(first.current.integrations, false)
    assert.equal(first.current.analytics, false)
    const member = await invite(),
      guest = await invite('guest')
    assert.equal((await request(member, {})).roster.find((r: { userId: string }) => r.userId === member).role, 'viewer')
    assert.equal((await request(guest, {})).roster.length, 0)
    await request(owner, { action: 'team', name: 'Product' }, 403)
    await request(member, { action: 'teamTools', team, tools: 'on' }, 403)
    await request(owner, { action: 'teamTools', team, tools: 'on' })
    await request(member, { action: 'preferences', tools: 'on' })
    assert.equal((await request(member, {})).preferences.tools, true)
    assert.equal((await request(owner, {})).preferences, undefined)
    const { id } = await request(owner, { action: 'create', team, code: 'design', url: 'https://example.org/design' })
    assert.deepEqual((await request(member, {})).list[0].permissions, ['open'])
    const set = { action: 'settings', features: 'on', multiple: 'on', hierarchy: 'on' }
    await request(member, set, 403)
    await request(owner, set)
    await request(member, { action: 'rename', name: 'Unauthorized' }, 403)
    await request(owner, { action: 'rename', name: 'Studio' })
    await request(owner, { action: 'renameTeam', team, name: 'Brand' })
    const renamed = await request(member, {})
    assert.equal(renamed.current.name, 'Studio')
    assert.equal(renamed.groups[0].name, 'Brand')
    await request(owner, { action: 'team', name: 'Product' })
    const product = (await request(owner, {})).groups.find((x: { name: string }) => x.name === 'Product').id
    const move = { action: 'structure', kind: 'team', target: product, parent: team }
    await request(member, move, 403)
    await request(owner, move)
    await request(owner, { ...move, target: team, parent: product }, 409)
    await request(owner, { ...move, parent: foreign }, 400)
    await request(owner, { ...move, kind: 'person', target: owner, parent: member })
    await request(owner, { ...move, kind: 'person', target: member, parent: owner }, 409)
    await request(owner, { ...move, kind: 'person', target: member, parent: guest }, 403)
    assert.equal((await request(guest, { chart: 'on' })).chart.length, 0)
    assert.equal((await request(member, { chart: 'on' })).chart.length, 2)
    await request(member, { action: 'edit', id, url: 'https://example.org/no' }, 403)
    await request(owner, { action: 'settings', features: 'on' }, 403)
    await request(owner, { action: 'settings', features: 'on', multiple: 'on' })
    assert.equal((await request(owner, { chart: 'on' })).chart.length, 0)
    await request(owner, move, 403)
    await request(owner, { action: 'remove', user: member })
    assert.equal(
      (await query('select manager_id from memberships where organization_id=$1 and user_id=$2', [org, owner]))[0]
        .manager_id,
      null,
    )
    assert.equal((await request(owner, { org: previous })).groups.length, 1)
  })
  test('instance controls are admin-only and disabling creation leaves invitations active', async () => {
    const admin = await createUser({ role: 'admin', twoFactorEnabled: true })
    const cookie = await sessionCookie(app, admin)
    const restricted = await sessionCookie(app, owner)
    const denied = await callServerFn(app, 'instanceSummary', {}, restricted, 'GET')
    assert.doesNotMatch(denied.body, /Operations/)
    const allowed = await callServerFn(app, 'instanceSummary', {}, cookie, 'GET')
    assert.match(allowed.body, /Operations/)
    try {
      await callServerFn(app, 'setWorkspaceCreation', false, cookie)
      assert.equal((await request(owner, {})).creation, false)
      await request(owner, { action: 'startTeam', name: 'Closed' }, 403)
      await request(owner, { action: 'createOrg', name: 'Closed' }, 403)
      const member = await invite()
      assert.equal((await request(member, {})).current.id, org)
    } finally {
      await query('delete from instance_options')
    }
  })
  test('the administrator dashboard separates personal and instance views', async () => {
    const admin = await createUser({ role: 'admin', twoFactorEnabled: true })
    const adminCookie = await sessionCookie(app, admin)
    const memberCookie = await sessionCookie(app, owner)
    await query(
      "insert into links(id,code,user_id,url) values('mine','myown',$1,'https://example.org/a'),('other','otherperson',$2,'https://example.org/b')",
      [admin, owner],
    )
    const list = async (cookie: string, instance: boolean) =>
      (await callServerFn(app, 'listLinks', { instance }, cookie, 'GET')).body
    assert.match(await list(adminCookie, false), /myown/)
    assert.doesNotMatch(await list(adminCookie, false), /otherperson/)
    assert.match(await list(adminCookie, true), /otherperson/)
    assert.doesNotMatch(await list(memberCookie, true), /myown/)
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
    const svg = await fetch(app.baseUrl + '/api/qr/oncall?format=svg&color=Cobalt&org=' + org, { headers: { cookie } })
    assert.equal(svg.headers.get('content-type'), 'image/svg+xml')
    assert.match(svg.headers.get('content-disposition')!, /oncall\.svg/)
    assert.match(await svg.text(), /<svg.*#304ccc/is)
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
