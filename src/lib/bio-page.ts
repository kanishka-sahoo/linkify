import { availableDesign } from './packages.server'
import { createServerFn } from '@tanstack/react-start'
import { and, eq, isNull, sql, desc } from 'drizzle-orm'
import { nanoid } from 'nanoid'
import { db } from './db'
import { bioPages as pages, pageVersions } from './schema'
import { parseBio, visible, type Bio } from './bio'
import { send } from './monitor.server'
import { scope, need, rows, domain, verifyDomain } from './platform.server'

function selection(input: unknown) {
  const d = input as Record<string, unknown> | undefined
  return { page: typeof d?.page === 'string' ? d.page : '', org: typeof d?.org === 'string' ? d.org : '' }
}
async function context(d: ReturnType<typeof selection>) {
  const s = await scope(d.org)
  if (s.org) need(s.admin)
  const where = s.org ? eq(pages.org, s.org) : and(isNull(pages.org), eq(pages.userId, s.uid))
  const all = await db.select().from(pages).where(where).orderBy(pages.handle)
  const page = d.page ? all.find((p) => p.id === d.page) : all[0]
  if (d.page && d.page !== 'new') need(page)
  return { ...s, all, page, where }
}
export const bioEditor = createServerFn({ method: 'GET' })
  .validator(selection)
  .handler(async ({ data }) => {
    const { all, page, access, uid, org } = await context(data)
    const choices = await rows<{ id: string; code: string; title: string }>(
      sql`select id,code,title from links l where ${access()} and (organization_id is null or audience='public') order by created_at desc limit 200`,
    )
    const campaigns = await rows<{ id: string; name: string }>(
      sql`select a.id,a.name from platform_assets a join links l on l.id=a.link where a.org is not distinct from ${org} and a.enabled and a.kind='campaign' and ${access('manage')} and (a.expires is null or a.expires>now()) order by a.created desc limit 200`,
    )
    const history = page
      ? await db
          .select()
          .from(pageVersions)
          .where(eq(pageVersions.page, page.id))
          .orderBy(desc(pageVersions.created))
          .limit(20)
      : []
    const submissions = page
      ? await rows<{ id: string; detail: { email: string; message: string }; created: string }>(
          sql`select id,detail,created from platform_events where asset=${page.id} and kind='submission' order by created desc limit 500`,
        )
      : []
    const counts = page
      ? await rows<{ kind: string; count: number }>(
          sql`select kind,count(*)::int from platform_events where asset=${page.id} and kind<>'submission' group by kind`,
        )
      : []
    const presets = await rows<{ name: string; colors: string[] }>(
      sql`select name,config->'colors' colors from platform_assets where kind='theme' and enabled and ${availableDesign()} and (org is not null or owner=${uid}) and org is not distinct from ${org} and ${process.env.LINKIFY_PLUGINS !== 'off'}`,
    )
    return {
      page,
      choices,
      campaigns,
      history,
      submissions,
      counts,
      presets,
      pages: all.map(({ id, handle }) => ({ id, handle })),
    }
  })

export const saveBio = createServerFn({ method: 'POST' })
  .validator((input: unknown) => {
    const v = input as Record<string, unknown>
    return { ...selection(v), ...parseBio(input), revision: typeof v.revision === 'number' ? v.revision : undefined }
  })
  .handler(async ({ data }) => {
    const { page, where, uid, org, access } = await context(data)
    const mine = and(where, eq(pages.id, page?.id ?? ''), eq(pages.revision, data.revision ?? page?.revision ?? 0))
    if (data.action === 'delete') {
      await db.delete(pages).where(mine)
      return
    }
    if (data.action === 'unpublish') {
      await db
        .update(pages)
        .set({ live: null, revision: sql`revision+1` })
        .where(mine)
      return
    }
    const { profile, handle } = data
    need(profile && handle)
    need(!page?.live || handle === page.handle, 'Unpublish before changing your handle.')
    for (const block of profile.links) {
      if (!block.ref && (!block.type || block.type === 'Button') && block.url && process.env.APP_BASE_URL) {
        const url = new URL(block.url)
        if (
          url.origin === new URL(process.env.APP_BASE_URL).origin &&
          !url.search &&
          !url.hash &&
          /^\/[a-zA-Z0-9_-]+$/.test(url.pathname)
        ) {
          const [match] = await rows(
            sql`select id from links l where code=${url.pathname.slice(1)} and ${access()} and (organization_id is null or audience='public')`,
          )
          need(match, 'Check this local URL. Only visible public links can be published.')
          block.ref = match.id
        }
      }
      if (block.ref) {
        const [target] = await rows(
          sql`select code from links l where id=${block.ref} and ${access()} and (organization_id is null or audience='public')`,
        )
        need(target, 'A linked short URL is missing or private. Replace it first.')
        block.url = (process.env.APP_BASE_URL || new URL(block.url).origin).replace(/\/$/, '') + '/' + target.code
      }
    }
    const changes = {
      handle,
      draft: profile,
      ...(org && data.action === 'publish' ? { userId: uid } : {}),
      ...(data.action === 'publish' ? { live: profile } : {}),
    }
    try {
      const [saved] = page
        ? await db
            .update(pages)
            .set({ ...changes, revision: sql`revision+1` })
            .where(mine)
            .returning({ id: pages.id })
        : await db
            .insert(pages)
            .values({ ...changes, userId: uid, org })
            .returning({ id: pages.id })
      need(saved, 'Another editor saved changes. Reload first.')
      return saved.id
    } catch (e) {
      if ((e as any).cause?.code === '23505') throw Error('That handle is taken. Try another.')
      throw e
    }
  })
export const managePage = createServerFn({ method: 'POST' })
  .validator((v: { page: string; org: string; action: string; value: string }) => v)
  .handler(async ({ data }) => {
    const { page } = await context(selection(data))
    need(page && page.id === data.page)
    const mine = eq(pages.id, page.id)
    if (data.action === 'tls') {
      need(page.domain && page.verified)
      const response = await send(new URL('https://' + page.domain + '/')).catch(() => null)
      return response ? 'HTTPS reachable · HTTP ' + response.status : 'TLS or connection check failed'
    }
    if (data.action === 'deleteResponse')
      await db.execute(
        sql`delete from platform_events where id=${data.value} and asset=${page.id} and kind='submission'`,
      )
    else if (data.action === 'verify') {
      need(page.domain && page.code)
      await verifyDomain(page.domain, page.code)
      await db
        .update(pages)
        .set({ verified: true })
        .where(and(mine, eq(pages.code, page.code)))
    } else if (data.action === 'domain')
      await db
        .update(pages)
        .set({ domain: data.value ? domain(data.value) : null, code: data.value ? nanoid() : null, verified: false })
        .where(mine)
    else throw Error('Unknown action')
  })
export const publicBio = createServerFn({ method: 'GET' })
  .validator((handle: unknown) => String(handle).toLowerCase())
  .handler(async ({ data }) => {
    const [p] = await rows<{ live: Bio; org: string | null; analytics: boolean }>(
      sql`select b.live,b.org,coalesce(o.analytics,true) analytics from bio_pages b join "user" u on u.id=b.user_id left join organizations o on o.id=b.org where handle=${data} and u.deactivated_at is null and u.role<>'guest' and (b.org is null or exists(select from active_members where organization_id=b.org and user_id=b.user_id and role in ('owner','admin')))`,
    )
    if (!p?.live) return null
    const refs = p.live.links.flatMap((b) => (b.ref ? [b.ref] : []))
    const codes = refs.length
      ? await rows(
          sql`select id,code from links where id in (select jsonb_array_elements_text(${JSON.stringify(refs)}::jsonb)) and organization_id is not distinct from ${p.org} and (organization_id is null or audience='public')`,
        )
      : []
    const profile = p.live
    profile.links = profile.links
      .filter((b) => visible(b))
      .flatMap((b) => {
        if (!b.ref) return [b]
        const code = codes.find((x) => x.id === b.ref)?.code
        if (!code) return []
        return [{ ...b, ref: undefined, url: new URL('/' + code, b.url).href }]
      })
    profile.measure = !!profile.measure && p.analytics
    return profile
  })
