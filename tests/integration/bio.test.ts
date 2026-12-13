import assert from 'node:assert/strict'
import { test } from 'node:test'
import { callServerFn, createUser, migrate, pool, query, resetDb, sessionCookie, skip, startApp } from './harness.ts'

test('bio drafts, publication, ownership and immediate withdrawal', { skip }, async (t) => {
  migrate()
  const app = await startApp()
  t.after(async () => {
    await app.stop()
    await pool.end()
  })
  await resetDb()
  const uid = await createUser(),
    other = await createUser()
  const cookie = await sessionCookie(app, uid),
    second = await sessionCookie(app, other)
  const profile = {
    name: 'Nora',
    about: 'Artist',
    theme: 'Iris',
    avatar: '',
    links: [{ label: 'Portfolio', url: 'https://example.org/studio' }],
  }
  const save = (action: string, fields = {}, actor = cookie) =>
    callServerFn(app, 'saveBio', { action, handle: 'Nora', profile, ...fields }, actor)
  const read = () => fetch(app.baseUrl + '/bio/nora')
  await save('save')
  assert.equal((await read()).status, 404)
  await save('publish')
  const live = await read()
  assert.equal(live.status, 200)
  assert.match(await live.text(), /Portfolio/)
  await save('save', { profile: { ...profile, about: 'Secret edit' } })
  await save('publish', { profile: { ...profile, name: 'Imposter' } }, second)
  await save('publish', { handle: 'other' })
  await save('publish', { profile: { ...profile, links: [{ label: 'Unsafe', url: 'javascript:alert(1)' }] } })
  const html = await (await read()).text()
  assert.match(html, /Portfolio/)
  assert.doesNotMatch(html, /Secret edit|Imposter|Unsafe/)
  assert.equal((await fetch(app.baseUrl + '/bio/other')).status, 404)
  await query('update "user" set deactivated_at=now() where id=$1', [uid])
  assert.equal((await read()).status, 404)
  await query('update "user" set deactivated_at=null where id=$1', [uid])
  await save('unpublish')
  assert.equal((await read()).status, 404)
  await save('delete')
  assert.equal((await query('select * from bio_pages')).length, 0)
  await query('update "user" set role=\'guest\' where id=$1', [other])
  await save('publish', {}, second)
  assert.equal((await query('select * from bio_pages')).length, 0)
})
