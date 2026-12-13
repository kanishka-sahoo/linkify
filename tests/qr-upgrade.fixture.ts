// Run manually against a dedicated, empty, local test database on migration 0018.
// Never reset a populated installation. See docs/qr-studio.md for the two passes.
import assert from 'node:assert/strict'
import { createUser, DATABASE_URL, pool, query } from './integration/harness.ts'

assert.ok(['localhost', '127.0.0.1'].includes(new URL(DATABASE_URL).hostname))
try {
  const action = process.argv[2]
  if (action === 'seed') {
    assert.deepEqual(await query('select id from "user" limit 1'), [])
    const id = await createUser({ twoFactorEnabled: true })
    await query("insert into links(id,code,user_id,url) values('poster','flyer',$1,'https://example.org/launch')", [id])
    await query("select start_team('single','a',$1,'Atlas')", [id])
    await query("select start_team('many','b',$1,'Studio')", [id])
    await query("update organizations set multiple=true,analytics=true where id='many'")
    await query("insert into teams(organization_id,id,name) values('many','c','Research')")
    await query('insert into workspace_preferences(user_id,tools) values($1,true)', [id])
    const p = {
      name: 'Kira',
      theme: 'Iris',
      avatar: '',
      about: 'Portfolio',
      links: [{ label: 'Launch', url: 'https://example.org/launch' }],
    }
    await query("insert into bio_pages(user_id,handle,draft,live) values($1,'kira',$2,$2)", [id, p])
  } else {
    assert.equal(action, 'verify')
    const states = await query(
      'select o.id,analytics,multiple,m.role,p.tools,o.studio,p.studio personal,(select count(*)::int from teams where organization_id=o.id) teams from organizations o join memberships m on m.organization_id=o.id join workspace_preferences p using(user_id) order by o.id',
    )
    assert.deepEqual(
      states,
      ['many', 'single'].map((id, i) => ({
        id,
        analytics: i === 0,
        multiple: i === 0,
        role: 'owner',
        tools: true,
        studio: false,
        personal: false,
        teams: 2 - i,
      })),
    )
    assert.equal((await query("select live from bio_pages where handle='kira'"))[0].live.name, 'Kira')
    assert.equal((await query("select url from links where code='flyer'"))[0].url, 'https://example.org/launch')
    assert.equal(
      (
        await query('select count(*)::int pending from link_events where next_attempt<=now() and delivered_at is null')
      )[0].pending,
      0,
    )
  }
} finally {
  await pool.end()
}
