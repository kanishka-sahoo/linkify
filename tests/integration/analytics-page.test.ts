import assert from 'node:assert/strict'
import { after, before, beforeEach, describe, test } from 'node:test'
import {
  callServerFn, client, createApiKey, createUser, migrate, pool, query, resetDb, sessionCookie, skip, startApp, type App,
} from './harness.ts'

// Regression tests for #4
describe('link analytics page', { skip }, () => {
  let app: App
  let ownerId: string
  let cookie: string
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
    ownerId = await createUser()
    cookie = await sessionCookie(app, ownerId)
  })

  const page = async (code: string) => {
    const res = await fetch(`${app.baseUrl}/dashboard/links/${code}`, { headers: { cookie }, redirect: 'manual' })
    return { status: res.status, html: await res.text() }
  }

  test("renders the owner's link", async () => {
    await client(app, await createApiKey(ownerId)).create({ url: 'https://example.com', code: 'mine' })
    const { status, html } = await page('mine')
    assert.equal(status, 200)
    assert.match(html, /Clicks over time/)
  })

  test('inline edits are scoped and preserve other fields', async () => {
    const { body } = await client(app, await createApiKey(ownerId)).create({
      url: 'https://example.com', code: 'inline', tags: ['launch'], maxClicks: 20,
    })
    const other = await sessionCookie(app, await createUser())
    const edit = (fields: object, actor = cookie) => callServerFn(app, 'editLinkField', { id: body.id, ...fields }, actor)
    await edit({ title: 'Spring' })
    await edit({ status: 'paused' })
    await edit({ title: 'Override' }, other)
    await edit({ status: 'active' }, other)
    const [row] = await query('select title, status, tags, max_clicks from links where id = $1', [body.id])
    assert.deepEqual(row, { title: 'Spring', status: 'paused', tags: ['launch'], max_clicks: 20 })
  })

  test('an unknown code is a 404 inside the dashboard layout', async () => {
    const { status, html } = await page('doesnotexist')
    assert.equal(status, 404)
    assert.match(html, /Link not found/)
    assert.match(html, /Go to your links/)
    assert.match(html, /Switch workspace/, 'workspace navigation should still render')
  })

  test("another user's link is indistinguishable from an unknown code", async () => {
    await client(app, await createApiKey(await createUser())).create({ url: 'https://example.com', code: 'theirs' })
    const { status, html } = await page('theirs')
    assert.equal(status, 404)
    assert.match(html, /Link not found/)
    assert.doesNotMatch(html, /example\.com/)
  })

  test('an invalid or reserved code is a 404, not a 500', async () => {
    assert.equal((await page('api')).status, 404)
    assert.equal((await page('bad.code')).status, 404)
  })
})
