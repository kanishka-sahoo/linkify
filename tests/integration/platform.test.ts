import { createHmac } from 'node:crypto'
import { catalog } from '../../src/lib/toolkit.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readdir, rmdir } from 'node:fs/promises'
import { pool, query, skip, migrate, resetDb, sessionCookie, createUser, startApp } from './harness.ts'
test('platform assets and public routes', { skip }, async (t) => {
  migrate()
  await resetDb()
  const dir = await mkdtemp('/tmp/lf-files-')
  const app = await startApp({ SHARE_DIRECTORY: dir, SLACK_SIGNING_SECRET: 'test-only-signature' })
  t.after(async () => {
    await app.stop()
    await pool.end()
    await rmdir(dir).catch(() => {})
  })
  const uid = await createUser({ twoFactorEnabled: true }),
    cookie = await sessionCookie(app, uid),
    base = app.baseUrl
  const post = (body: unknown, path = '/api/tools', session = cookie) =>
    fetch(base + path, {
      method: 'POST',
      headers: { cookie: session, origin: base, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    })
  const tool = async (body: unknown) => {
    const r = await post(body)
    const data = await r.json()
    assert.equal(r.status, 200, JSON.stringify(data))
    return data
  }
  const get = (url: string, session = '') =>
    fetch(base + url, {
      headers: {
        cookie: session,
        'user-agent':
          'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/133.0.0.0 Safari/537.36',
      },
      redirect: 'manual',
    })
  await query(
    "insert into links(id,code,user_id,url,click_count) values('abc','alpha',$1,'https://example.org/a',10)",
    [uid],
  )
  await t.test('preview, password, atomic reveal and cleanup', async () => {
    const route = '/api/shares',
      value = JSON.stringify({ note: 'private', files: [], links: [] })
    const { id } = await (
      await post({ action: 'create', name: 'test', hours: '1', uses: '1', value, password: '123' }, route)
    ).json()
    assert.ok(id)
    assert.equal((await get('/share/' + id)).status, 200)
    assert.equal((await post({ action: 'reveal', id }, route, '')).status, 403)
    const reveal = () => post({ action: 'reveal', id, password: '123' }, route, '')
    const results = await Promise.all([reveal(), reveal()])
    assert.deepEqual(results.map((r) => r.status).sort(), [200, 403])
    assert.equal((await results.find((r) => r.ok)!.json()).value, value)
    assert.deepEqual(await readdir(dir), [])
  })
  await t.test('campaign visits, conversion deduplication and private report', async () => {
    const { id } = await tool({
      action: 'create',
      kind: 'campaign',
      name: 'Launch',
      link: 'abc',
      currency: 'USD',
      weight: 50,
      sample: 10,
      goal: 'orders',
      source: 'print',
      timezone: 'UTC',
    })
    const r = await get('/c/' + id)
    assert.equal(r.status, 302)
    assert.match(r.headers.get('location')!, /utm_source=print/)
    const list = async () => (await tool({ action: 'list' })).assets.find((a: { id: string }) => a.id === id).config
    const data = {
      action: 'ingest',
      kind: 'conversion',
      id,
      token: (await list()).token,
      eventId: 'one',
      consent: 'yes',
      revenue: 10,
    }
    assert.equal((await tool(data)).accepted, true)
    assert.equal((await tool(data)).accepted, false)
    assert.deepEqual((await tool({ action: 'stats', id })).counts, { visit: 1, conversion: 1, revenue: 10 })
    await tool({ action: 'publish', id })
    const path = '/report/' + (await list()).report
    const report = await (await get(path)).text()
    assert.match(report, /1 conversions/)
    assert.doesNotMatch(report, /example.org|revenue|Launch/)
    assert.match((await get('/c/' + id + '?via=qr')).headers.get('location')!, /utm_source=qr/)
    assert.match((await get('/c/' + id + '?via=bio')).headers.get('location')!, /utm_source=bio/)
    await tool({ action: 'revoke', id })
    assert.equal((await get(path)).status, 404)
    assert.equal((await tool({ action: 'health', days: 30 }))[0].uses, 'campaign · Launch')
  })
  await t.test('paused workflow, dry run and ordered effects', async () => {
    const workflow = {
      kind: 'workflow',
      name: 'Count',
      link: 'abc',
      definition: JSON.stringify({
        version: 2,
        trigger: 'clicks',
        threshold: 5,
        steps: [{ effect: 'notify' }, { effect: 'propose', destination: 'https://example.org/b' }],
      }),
    }
    assert.match((await tool({ ...workflow, action: 'dry' })).message, /Ready/)
    const { id } = await tool({ ...workflow, action: 'create' })
    await query('select run_sequences()')
    assert.equal((await query('select * from platform_events where asset=$1', [id])).length, 0)
    await tool({ action: 'toggle', id })
    for (let i = 0; i < 3; i++) await query('select run_sequences()')
    assert.equal((await query("select * from platform_events where kind='step' and asset=$1", [id])).length, 2)
    assert.equal((await query('select * from change_sets')).length, 1)
  })
  await t.test('workspace alias and fixed host', async () => {
    await query("select start_team('org','staff',$1,'Atlas')", [uid])
    await query(
      "insert into links(id,organization_id,steward_id,code,url,audience) values('doc','org',$1,'docs','https://example.org/docs','members')",
      [uid],
    )
    await tool({ org: 'org', kind: 'alias', action: 'create', name: 'ticket', type: 'number', link: 'doc' })
    assert.match((await get('/go/ticket/42')).headers.get('location') || '', /login/)
    assert.equal((await get('/go/ticket/42', cookie)).headers.get('location'), 'https://example.org/docs/42')
    assert.equal((await get('/go/ticket/evil', cookie)).status, 404)
    assert.equal((await get('/go/ticket/42', await sessionCookie(app, await createUser()))).status, 404)
  })
  await t.test('verified origin, consent, no raw URL and deduplicated site event', async () => {
    const { id } = await tool({ action: 'create', kind: 'site', name: 'studio.example', retention: 30 })
    const send = (consent: string) =>
      fetch(base + '/api/collect', {
        method: 'POST',
        headers: {
          origin: 'https://studio.example',
          'user-agent':
            'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/133.0.0.0 Safari/537.36',
        },
        body: JSON.stringify({
          event: 'signup',
          eventId: 'same',
          kind: 'custom',
          consent,
          id,
          url: 'https://secret.test',
          source: 'a?private',
        }),
      })
    await send('yes')
    await query('update platform_assets set enabled=true,config=config||\'{"verified":true}\' where id=$1', [id])
    await send('no')
    assert.equal((await tool({ action: 'stats', id })).groups.length, 0)
    await send('yes')
    await send('yes')
    const stats = await tool({ action: 'stats', id })
    assert.equal(stats.counts.custom, 1)
    assert.doesNotMatch(JSON.stringify(stats), /private|secret/)
  })

  await t.test('scoped impact and offline install, upgrade and rollback', async () => {
    const result = await tool({ action: 'impact', ids: ['abc'] })
    assert.match(result[0].refs, /campaign/)
    const install = (version: number) =>
      tool({
        action: 'create',
        kind: 'theme',
        name: 'Pine',
        allow: 'on',
        definition: JSON.stringify({ ...catalog[0], version }),
      })
    const { id } = await install(1)
    await install(2)
    await tool({ action: 'rollback', id })
    assert.equal((await query('select config from platform_assets where id=$1', [id]))[0].config.version, 1)
    assert.equal(
      (await post({ action: 'delete', id }, '/api/tools', await sessionCookie(app, await createUser()))).ok,
      false,
    )
    await tool({ action: 'delete', id })
  })
  await t.test('signed Slack command returns a private draft', async () => {
    const time = String(Math.floor(Date.now() / 1000)),
      body = new URLSearchParams({ text: 'https://example.org/review' }).toString()
    const send = (sig: string) =>
      fetch(base + '/api/chat/slack', {
        method: 'POST',
        headers: { 'x-slack-request-timestamp': time, 'x-slack-signature': sig },
        body,
      })
    assert.equal((await send('invalid')).status, 403)
    const result = await (
      await send(
        'v0=' +
          createHmac('sha256', 'test-only-signature')
            .update('v0:' + time + ':' + body)
            .digest('hex'),
      )
    ).json()
    assert.equal(result.response_type, 'ephemeral')
    assert.match(result.text, /dashboard#save=/)
  })
})
