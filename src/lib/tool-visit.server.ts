import { sql } from 'drizzle-orm'
import { nanoid } from 'nanoid'
import { isbot } from 'isbot'
import { rows, liveOwner, collection } from './platform.server'
import { auth } from './auth'
import { accountRestriction } from './account-policy'
import { visit } from './visit.server'
import { parameter } from './toolkit'
import { statistics } from './tools.server'
const headers = { 'cache-control': 'private, no-store', 'referrer-policy': 'no-referrer' }
const missing = () => new Response('Unavailable', { status: 404, headers })
function html(content: string) {
  return new Response(
    '<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><title>Linkify</title><main style="font:18px/1.6 system-ui;max-width:35rem;margin:10vh auto;padding:1rem"><b>Linkify</b>' +
      content +
      '</main>',
    {
      headers: {
        ...headers,
        'content-type': 'text/html; charset=utf-8',
        'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'",
      },
    },
  )
}
export async function report(id: string) {
  const [a] = await rows(
    sql`select a.id from platform_assets a join links l on l.id=a.link where a.kind='campaign' and a.enabled and a.config->>'report'=${id} and (a.config->>'until')::bigint>${Date.now()} and ${collection} and ${liveOwner} and (l.user_id=a.owner or 'stats'=any(link_rights(l,a.owner))) and l.organization_id is not distinct from a.org`,
  )
  if (!a) return missing()
  const { counts } = await statistics(a.id, true)
  return html(
    `<h1>Campaign report</h1><p>${counts.impression || 0} impressions</p><p>${counts.visit || 0} visits</p><p>${counts.conversion || 0} conversions</p>`,
  )
}
export async function campaign(request: Request, id: string) {
  const [a] = await rows(
    sql`select a.*,${collection} collect,expires<=now() ended from platform_assets a where a.kind='campaign' and a.id=${id} and a.enabled and (due is null or due<=now()) and ${liveOwner}`,
  )
  if (!a) return missing()
  const cfg = a.config
  const medium = new URL(request.url).searchParams.get('via')
  const source = medium === 'qr' || medium === 'bio' ? medium : cfg.source
  const alternate =
    cfg.variant &&
    !cfg.stopped &&
    a.collect &&
    !a.ended &&
    Math.random() * 100 < cfg.weight &&
    (await rows(sql`select count(*)::int n from platform_events where asset=${id} and kind='visit'`))[0].n < cfg.sample
  const target = a.ended ? cfg.end : alternate ? cfg.variant : a.link
  const [l] = await rows(
    sql`select l.code,l.privacy_enabled from links l where l.id=${target} and l.organization_id is not distinct from ${a.org} and (l.user_id=${a.owner} or (l.audience='public' and 'manage'=any(link_rights(l,${a.owner})))) and not protected_link(l) and (${!cfg.variant} or l.password_hash is null)`,
  )
  if (!l) return missing()
  return visit(request, l.code, request.method === 'POST', undefined, target, async (url, plain) => {
    if (a.ended) return url
    if (a.collect && !l.privacy_enabled && !isbot(request.headers.get('user-agent')))
      await rows(
        sql`insert into platform_events(id,asset,kind,detail) values(${nanoid()},${id},'visit',${JSON.stringify({ variant: alternate ? 'B' : 'A', source })}::jsonb)`,
      ).catch(() => {})
    if (!plain) return url
    const u = new URL(url)
    u.searchParams.set('utm_source', source)
    u.searchParams.set('utm_campaign', a.name)
    if (cfg.variant) u.searchParams.set('utm_content', alternate ? 'B' : 'A')
    return u.href
  })
}
const esc = (v: string) => v.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;')
export async function shortcut(request: Request) {
  const u = new URL(request.url),
    [, root, name, value = '', ...rest] = u.pathname.split('/')
  if (u.pathname === '/go' || u.pathname === '/go/') return visit(request, 'go', request.method === 'POST')
  if (root !== 'go' || !name || rest.length || !/^[a-z0-9-]+$/i.test(name)) return missing()
  const session = await auth.api.getSession({ headers: request.headers })
  if (!session)
    return new Response(null, {
      status: 302,
      headers: { ...headers, location: '/login?redirect=' + encodeURIComponent(u.pathname + u.search) },
    })
  if (accountRestriction(session.user)) return missing()
  const uid = session.user.id,
    org = u.searchParams.get('org') || '',
    choice = u.searchParams.get('pick') || ''
  const matches = await rows(
    sql`select a.*,o.name workspace,t.name team,l.code,${collection} collect from platform_assets a join organizations o on o.id=a.org join active_members m on m.organization_id=o.id and m.user_id=${uid} and m.role<>'guest' join links l on l.id=a.link and l.organization_id=a.org left join teams t on t.id=a.config->>'team' and t.organization_id=o.id where a.kind='alias' and a.enabled and a.name=${name.toLowerCase()} and (${org}='' or a.org=${org}) and 'open'=any(link_rights(l,${uid})) and ${liveOwner} and (a.config->>'team'='' or exists(select from team_members where team_id=t.id and organization_id=o.id and user_id=${uid})) and (a.config->>'type'='none' or not protected_link(l))`,
  )
  const options = matches.filter((m) => m.team || !matches.some((t) => t.team && t.org === m.org))
  if (options.length > 1 && !choice)
    return html(
      '<h1>Choose a shortcut</h1>' +
        options
          .map(
            (m) =>
              '<p><a href="?pick=' +
              encodeURIComponent(m.id) +
              '">' +
              esc(m.workspace + ' · ' + (m.team || name)) +
              '</a></p>',
          )
          .join(''),
    )
  const a = options.find((m) => !choice || choice === m.id)
  if (!a) return missing()
  if (a.config.type === 'none') {
    if (value) return missing()
  } else
    try {
      parameter('https://example.org', a.config.type, value)
    } catch {
      return missing()
    }
  return visit(request, a.code, request.method === 'POST', undefined, a.link, async (url, plain) => {
    if (a.collect)
      await rows(
        sql`insert into platform_events(id,asset,kind,detail) values(${nanoid()},${a.id},'open',${JSON.stringify({ user: uid })}::jsonb)`,
      ).catch(() => {})
    return value && plain ? parameter(url, a.config.type, value) : url
  })
}
