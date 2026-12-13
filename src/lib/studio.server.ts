import { and, eq, isNull, sql, desc } from 'drizzle-orm'
import { nanoid } from 'nanoid'
import { db } from './db'
import { links, placements, qrDesigns } from './schema'
import { auditEvent } from './audit'
import { LinkError } from './link-service'
import { checkDesign } from './qr-studio'
import { sha256 } from './keys'

function requireValue(ok: unknown, message = 'QR Studio access denied'): asserts ok {
  if (!ok) throw new LinkError(message, 403)
}
export async function studioAllowed() {
  return (
    process.env.LINKIFY_QR_STUDIO !== 'off' &&
    (await db.execute(sql`select studio from instance_options where id=1`)).rows[0]?.studio !== false
  )
}
function scope(uid: string, org: string | null) {
  const design = org
    ? eq(qrDesigns.organizationId, org)
    : and(isNull(qrDesigns.organizationId), eq(qrDesigns.userId, uid))
  const link = org
    ? and(eq(links.organizationId, org), sql`'view'=any(link_rights(links,${uid}))`)
    : and(isNull(links.organizationId), eq(links.userId, uid))
  const manager = org ? sql<boolean>`'manage'=any(link_rights(links,${uid}))` : sql<boolean>`true`
  return { design, link, manager }
}
export async function studioCounts(uid: string, org: string | null) {
  const { design, link, manager } = scope(uid, org)
  const [designs, active] = await Promise.all([
    db.$count(qrDesigns, design),
    db.$count(
      placements,
      and(
        isNull(placements.retiredAt),
        sql`${placements.linkId} in (${db.select({ id: links.id }).from(links).where(and(link, manager))})`,
      ),
    ),
  ])
  return { designs, active }
}
function fingerprint(l: typeof links.$inferSelect) {
  return sha256(JSON.stringify([l.url, l.rules, l.usingBackup ? l.backupUrl : null, l.expiredRedirectUrl]))
}
export async function studioData(uid: string, org: string | null, d: Record<string, string>) {
  const { design, link, manager } = scope(uid, org)
  const designs = await db.select().from(qrDesigns).where(design).orderBy(desc(qrDesigns.revision), qrDesigns.name)
  const targets = await db
    .select({ id: links.id, code: links.code, title: links.title, manage: manager })
    .from(links)
    .where(
      and(
        link,
        d.search
          ? sql`(${links.code} ilike ${'%' + d.search + '%'} or ${links.title} ilike ${'%' + d.search + '%'})`
          : undefined,
        d.after ? sql`${links.code}>${d.after}` : undefined,
      ),
    )
    .orderBy(links.code)
    .limit(101)
  const stats = org
    ? sql`'stats'=any(link_rights(links,${uid})) and exists(select from organizations where id=${org} and analytics)`
    : sql`true`
  const rows = await db
    .select({
      p: placements,
      l: links,
      visits: sql<
        number | null
      >`case when ${stats} then (select count(*)::int from clicks c where c.link_id=links.id and c.placement_id=placements.id and c.outcome='redirected') end`,
      ordinary: sql<
        number | null
      >`case when ${stats} then (select count(*)::int from clicks c where c.link_id=links.id and c.placement_id is null and c.outcome='redirected') end`,
    })
    .from(placements)
    .innerJoin(links, eq(links.id, placements.linkId))
    .where(
      and(
        link,
        manager,
        d.cursor ? sql`${placements.id}>${d.cursor}` : undefined,
        d.find
          ? sql`(${placements.label} ilike ${'%' + d.find + '%'} or ${links.code} ilike ${'%' + d.find + '%'} or ${placements.printRun} ilike ${'%' + d.find + '%'})`
          : undefined,
      ),
    )
    .orderBy(placements.id)
    .limit(51)
  return {
    designs,
    targets: targets.slice(0, 100),
    next: targets.length > 100 ? targets[99].code : null,
    inventory: rows.slice(0, 50).map(({ p, l, visits, ordinary }) => ({
      id: p.id,
      linkId: l.id,
      code: l.code,
      label: p.label,
      owner: p.owner,
      run: p.printRun,
      quantity: p.quantity,
      verified: p.verifiedAt,
      retired: p.retiredAt,
      design: p.designId,
      base: p.printBase,
      changed: !!p.destinationHash && p.destinationHash !== fingerprint(l),
      visits,
      ordinary,
    })),
    cursor: rows.length > 50 ? rows[49].p.id : null,
  }
}
export async function studioAction(uid: string, org: string | null, d: Record<string, string>, headers: Headers) {
  const enabled = org
    ? sql`select from organizations o join active_members m on o.id=m.organization_id where o.id=${org} and o.studio and m.user_id=${uid} and m.role<>'guest'`
    : sql`select from workspace_preferences where user_id=${uid} and studio`
  requireValue((await studioAllowed()) && (await db.execute(enabled)).rows.length, 'Enable QR Studio in Features first')
  const { action } = d
  if (action === 'studioLoad') return studioData(uid, org, d)
  const { design, link, manager } = scope(uid, org)
  if (action === 'studioCheck') {
    if (d.link) {
      requireValue(await db.$count(links, and(link, eq(links.id, d.link))))
      if (d.placement)
        requireValue(
          await db.$count(
            placements,
            and(eq(placements.id, d.placement), eq(placements.linkId, d.link), isNull(placements.retiredAt)),
          ),
        )
    }
    return { ok: true }
  }
  let id = d.resource || nanoid()
  const isDesign = ['studioSave', 'studioDelete'].includes(action)
  const text = (v: string) => {
    requireValue(v?.trim() && v.length <= 80, 'Use 1–80 characters')
    return v.trim()
  }
  if (isDesign) {
    const mine = and(
      design,
      eq(qrDesigns.userId, uid),
      eq(qrDesigns.id, id),
      eq(qrDesigns.revision, Number(d.revision || 1)),
    )
    if (action === 'studioDelete') requireValue((await db.delete(qrDesigns).where(mine).returning()).length)
    else {
      let style
      try {
        style = checkDesign(JSON.parse(d.style))
      } catch {
        throw new LinkError('Check colours, logo, caption and size', 400)
      }
      const name = text(d.name)
      if (d.resource)
        requireValue(
          (
            await db
              .update(qrDesigns)
              .set({ style, name, revision: sql`revision+1` })
              .where(mine)
              .returning()
          ).length,
          'Design changed or owned by another user',
        )
      else {
        requireValue((await db.$count(qrDesigns, design)) < 20, 'Each workspace can save 20 designs')
        await db.insert(qrDesigns).values({ id, name, style, userId: uid, organizationId: org })
      }
    }
  } else {
    const [l] = await db
      .select()
      .from(links)
      .where(and(link, manager, eq(links.id, d.link)))
    requireValue(l)
    if (action === 'studioPlace') {
      const quantity = Number(d.quantity)
      requireValue(Number.isInteger(quantity) && quantity > 0 && quantity <= 10000000, 'Check the print quantity')
      if (d.design) requireValue(await db.$count(qrDesigns, and(design, eq(qrDesigns.id, d.design))))
      requireValue(/^[A-Za-z0-9_-]{16,50}$/.test(d.job), 'Missing print job ID')
      id = d.job
      const printBase = (process.env.APP_BASE_URL || headers.get('origin')!).replace(/\/$/, '')
      const inserted = await db
        .insert(placements)
        .values({
          id,
          linkId: l.id,
          label: text(d.label),
          owner: text(d.owner),
          quantity,
          printRun: text(d.run),
          designId: d.design || null,
          printBase,
          destinationHash: fingerprint(l),
        })
        .onConflictDoNothing()
        .returning()
      if (!inserted.length) {
        requireValue(await db.$count(placements, and(eq(placements.id, id), eq(placements.linkId, l.id))))
        return { ok: true, id }
      }
    } else {
      requireValue(['studioRetire', 'studioVerify'].includes(action))
      requireValue(
        (
          await db
            .update(placements)
            .set(
              action === 'studioRetire'
                ? { retiredAt: new Date() }
                : { verifiedAt: new Date(), destinationHash: fingerprint(l) },
            )
            .where(and(eq(placements.id, id), eq(placements.linkId, l.id), isNull(placements.retiredAt)))
            .returning()
        ).length,
      )
    }
  }
  await auditEvent({
    organizationId: org,
    actorUserId: uid,
    action: 'qr.' + action.slice(6).toLowerCase(),
    targetType: isDesign ? 'design' : 'placement',
    targetId: id,
    headers,
  })
  return { ok: true, id }
}
