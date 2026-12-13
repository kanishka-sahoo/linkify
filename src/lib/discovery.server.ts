import { sql, and, inArray } from 'drizzle-orm'
import { nanoid } from 'nanoid'
import { db } from './db'
import { sources, links, evidence } from './schema'
import { scopedLinks, type Actor } from './link-access'
import { send } from './monitor.server'
import { hitLimit } from './ratelimit'

export async function impact(actor: Actor, ids: string[], analytics = true) {
  if (!ids.length) return []
  return (
    await db.execute(sql`select l.id,l.code,
 (select json_agg(x) from (
 select a.kind,a.name from platform_assets a where (a.link=l.id or a.config->>'variant'=l.id or a.config->>'end'=l.id) and a.org is not distinct from l.organization_id and a.owner=${actor.id} and kind<>'dismiss'
 union all select 'Bio page',handle from bio_pages b where b.user_id=${actor.id} and b.org is not distinct from l.organization_id and (b.live->'links' @> jsonb_build_array(jsonb_build_object('ref',l.id)) or b.draft->'links' @> jsonb_build_array(jsonb_build_object('ref',l.id))))x) managed,
 (select json_agg(json_build_object('label',label,'owner',owner,'quantity',quantity)) from placements where link_id=l.id and retired_at is null) placements,
 (select json_agg(json_build_object('source',s.root,'path',e.path,'anchor',anchor,'seen',seen,'coverage',coverage,'stale',seen<now()-interval '7 days')) from evidence e join sources s on s.id=e.source_id where e.link_id=l.id and s.actor=${actor.id} and s.organization_id is not distinct from l.organization_id) references_found,
 case when ${analytics} and not l.privacy_enabled and (l.organization_id is null or 'stats'=any(link_rights(l,${actor.id}))) then
 (select json_agg(h) from (select substring(referrer from '^(?:https?://)?([a-zA-Z0-9.-]+)') domain,max(timestamp) seen from clicks where link_id=l.id and referrer is not null group by 1 order by 2 desc limit 10) h) end inferred
 from links l where l.id in (select id from links where ${inArray(links.id, ids)} and ${scopedLinks(actor, 'edit')})`)
  ).rows
}

export async function scan(actor: Actor, root: string) {
  if (!(await hitLimit('scan:' + actor.id, 10, 3600000)).allowed) throw Error('Scan limit reached')
  const url = new URL(root)
  if (url.search || url.hash || url.username || url.password || root.length > 500)
    throw Error('Use a public root without query parameters')
  const git = url.hostname === 'github.com'
  const repo = url.pathname.replace(/^\//, '').replace(/\/$/, '')
  if (git && !/^[\w.-]+\/[\w.-]+$/.test(repo)) throw Error('Use https://github.com/owner/repository')
  const base = new URL(process.env.APP_BASE_URL!)
  if (url.origin === base.origin) throw Error('Choose a source outside the redirect service')
  const id = nanoid()
  const paths = [url.href]
  if (git) {
    const tree = await send(new URL('https://api.github.com/repos/' + repo + '/git/trees/HEAD?recursive=1'))
    if (tree.status !== 200) throw Error('Public repository unavailable')
    const files = JSON.parse(tree.text).tree as { path: string }[]
    paths.splice(
      0,
      1,
      ...files
        .filter((f) => /\.(mdx?|html?|txt|rst)$/i.test(f.path))
        .slice(0, 20)
        .map(
          (f) =>
            'https://raw.githubusercontent.com/' +
            repo +
            '/HEAD/' +
            f.path.split('/').map(encodeURIComponent).join('/'),
        ),
    )
  }
  const matches = new Map<string, { code: string; path: string; anchor: string }>()
  let checked = 0
  for (let index = 0; index < paths.length && index < 20;) {
    const batch = paths.slice(index, index + 4)
    index += batch.length
    await Promise.all(
      batch.map(async (path) => {
        const r = await send(new URL(path)).catch(() => null)
        if (!r || r.status !== 200) return
        checked++
        for (const match of r.text.matchAll(/https?:\/\/[^\s<>"'\x60)\]]+/gi)) {
          let dest: URL
          try {
            dest = new URL(match[0])
          } catch {
            continue
          }
          if (dest.origin !== base.origin || !/^\/[\w-]{1,64}$/.test(dest.pathname) || matches.size >= 500) continue
          matches.set(path + dest.href, { code: dest.pathname.slice(1), path, anchor: dest.hash.slice(0, 120) })
        }
        if (!git)
          for (const m of r.text.matchAll(/href=["']([^"']+)["']/gi)) {
            if (paths.length >= 20) break
            try {
              const u = new URL(m[1], path)
              u.hash = ''
              if (
                u.origin !== base.origin &&
                u.origin === url.origin &&
                u.pathname.startsWith(url.pathname) &&
                !u.search &&
                !u.username &&
                !u.password &&
                u.href.length <= 500 &&
                !paths.includes(u.href)
              )
                paths.push(u.href)
            } catch {
              continue
            }
          }
      }),
    )
  }
  if (!checked) throw Error('No readable public pages found. Prior evidence retained.')
  const coverage = checked + ' of ' + paths.length + ' selected pages · up to 20 files, first 256 KiB each · partial'
  const found = matches.size
    ? await db
        .select({ id: links.id, code: links.code })
        .from(links)
        .where(
          and(
            scopedLinks(actor, 'edit'),
            inArray(
              links.code,
              [...matches.values()].map((m) => m.code),
            ),
          ),
        )
    : []
  const rows = [...matches.values()].flatMap((m) => {
    const link = found.find((l) => l.code === m.code)
    return link ? [{ sourceId: id, linkId: link.id, path: m.path.slice(0, 500), anchor: m.anchor }] : []
  })
  await db
    .insert(sources)
    .values({ id, actor: actor.id, organizationId: actor.organizationId, root, checked: new Date(), coverage })
  if (rows.length) await db.insert(evidence).values(rows).onConflictDoNothing()
  return { id, coverage, references: rows.length, message: coverage + ' · ' + rows.length + ' references found' }
}
