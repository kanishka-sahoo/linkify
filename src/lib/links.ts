import { notFound } from '@tanstack/react-router'
import { createServerFn } from '@tanstack/react-start'
import { getRequestHeaders } from '@tanstack/react-start/server'
import { nanoid } from 'nanoid'
import { and, desc, eq, inArray, sql } from 'drizzle-orm'
import { credentialAllowed } from './workspace-auth'
import { db } from './db'
import { clicks, links, revisions, apiKeys, user as userTable } from './schema'
import { auth } from './auth'
import { generateApiKey, hashPassword } from './keys'
import { API_SCOPES, type ApiScope } from './api-scopes'
import { hitLimit } from './ratelimit'
import { auditEvent } from './audit'
import { GUEST_READ_ONLY, accountRestriction, isGuest } from './account-policy'
import {
  normalizeTags, parseLinkInput, safeLink, validateCode,
} from './link-domain'
import { getClickStats, previousClicks } from './stats'
import { canWritePersonalLinks, personalLinkById, personalLinks } from './link-access'
import { compareDays, seriesStart } from './click-stats'
import { parseClickLogCursor, parseClickLogFilter, queryClickLog, withoutPersonalData } from './click-log'

export {
  MAX_LINK_PASSWORD_LEN, getLinkAvailability, normalizeTags, parseLinkInput,
  safeLink, validateCode, validateUrl,
} from './link-domain'
export type { LinkInput, LinkStatus, SafeLink } from './link-domain'
export { personalLinks } from './link-access'

async function requireUser() {
  const session = await auth.api.getSession({ headers: getRequestHeaders() })
  if (!session) throw new Error('Unauthorized')
  const restriction = accountRestriction(session.user)
  if (restriction) throw new Error(restriction)
  return session.user
}

/** requireUser() for anything that changes data; guests are read-only. */
async function requireEditor() {
  const user = await requireUser()
  if (!canWritePersonalLinks(user)) throw new Error(GUEST_READ_ONLY)
  return user
}

const CREATE_LIMIT = 30
const CREATE_WINDOW_MS = 60 * 60 * 1000

async function enforceCreateLimit(userId: string) {
  const { allowed, retryAfterSec } = await hitLimit(`create:${userId}`, CREATE_LIMIT, CREATE_WINDOW_MS)
  if (!allowed) {
    const mins = Math.ceil(retryAfterSec / 60)
    throw new Error(`Rate limit reached — you can create more links in ~${mins} min`)
  }
}

function asObject(input: unknown): Record<string, unknown> {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Invalid input')
  return input as Record<string, unknown>
}

function parseId(input: unknown) {
  const value = asObject(input)
  if (typeof value.id !== 'string' || !value.id || value.id.length > 128) throw new Error('Invalid id')
  return value.id
}

function parseIds(input: unknown) {
  const value = asObject(input)
  if (!Array.isArray(value.ids) || value.ids.length > 100) throw new Error('Provide at most 100 ids')
  if (value.ids.some((id) => typeof id !== 'string' || !id || id.length > 128)) throw new Error('Invalid id')
  return value.ids as string[]
}

function dashboardScope(input: unknown) {
  return !!input && typeof input === 'object' && 'instance' in input && input.instance === true
}
export const listLinks = createServerFn({ method: 'GET' })
  .validator(dashboardScope)
  .handler(async ({ data }) => {
    const user = await requireUser()
    const owned = and(
      personalLinks(user, 'view'),
      user.role === 'admin' && !data ? eq(links.userId, user.id) : undefined,
    )
    const rows = await db.select().from(links).where(owned).orderBy(desc(links.createdAt))
    return rows.map(safeLink)
  })

export const createLink = createServerFn({ method: 'POST' })
  .validator((input: unknown) => parseLinkInput(input))
  .handler(async ({ data }) => {
    const user = await requireEditor()
    await enforceCreateLimit(user.id)
    const url = data.url
    const code = data.code ?? nanoid(7)

    const [existing] = await db.select({ id: links.id }).from(links).where(eq(links.code, code))
    if (existing) throw new Error(`"${code}" is already taken`)

    const [row] = await db
      .insert(links)
      .values({
        id: nanoid(),
        code,
        url,
        title: data.title ?? null,
        tags: normalizeTags(data.tags),
        status: data.status ?? 'active',
        startsAt: data.startsAt ? new Date(data.startsAt) : null,
        expiresAt: data.expiresAt ? new Date(data.expiresAt) : null,
        expiredRedirectUrl: data.expiredRedirectUrl ?? null,
        maxClicks: data.maxClicks ?? null,
        privacyEnabled: data.privacyEnabled ?? false,
        passwordHash: data.password ? hashPassword(data.password) : null,
        userId: user.id,
      })
      .returning()
    await auditEvent({
      action: 'link.created', actorUserId: user.id, targetType: 'link', targetId: row.id,
      headers: getRequestHeaders(),
    })
    return safeLink(row)
  })

/** Inline edits must not overwrite unrelated fields from a stale row. */
export const editLinkField = createServerFn({ method: 'POST' })
  .validator((input: unknown) => {
    const value = asObject(input)
    const id = parseId(input)
    if (typeof value.title === 'string') {
      return { id, title: parseLinkInput({ title: value.title }, true).title ?? null }
    }
    if (value.status !== 'paused' && value.status !== 'active') throw new Error('Invalid status')
    return { id, status: value.status as 'paused' | 'active' }
  })
  .handler(async ({ data }) => {
    const actor = await requireEditor()
    const { id, ...fields } = data
    const [row] = await db.update(links).set({ ...fields, changedBy: actor.id, changeReason: 'Inline edit', updatedAt: new Date() })
      .where(personalLinkById(id, actor, 'edit')).returning({ id: links.id })
    if (!row) throw new Error('Link not found')
    await auditEvent({ action: 'link.updated', actorUserId: actor.id, targetType: 'link',
      targetId: id, headers: getRequestHeaders() })
    return row
  })

export const updateLink = createServerFn({ method: 'POST' })
  .validator((input: unknown) => {
    const value = asObject(input)
    return {
      ...parseLinkInput(input),
      code: validateCode(value.code),
      id: parseId(input),
      removePassword: value.removePassword === true,
    }
  })
  .handler(async ({ data }) => {
    const user = await requireEditor()
    const owned = personalLinks(user, 'edit')
    const url = data.url
    const code = data.code!

    const [conflict] = await db
      .select({ id: links.id })
      .from(links)
      .where(and(eq(links.code, code), sql`${links.id} != ${data.id}`))
    if (conflict) throw new Error(`"${code}" is already taken`)

    const [row] = await db
      .update(links)
      .set({
        url,
        code,
        title: data.title ?? null,
        tags: normalizeTags(data.tags),
        status: data.status ?? 'active',
        startsAt: data.startsAt ? new Date(data.startsAt) : null,
        expiresAt: data.expiresAt ? new Date(data.expiresAt) : null,
        expiredRedirectUrl: data.expiredRedirectUrl ?? null,
        maxClicks: data.maxClicks ?? null,
        privacyEnabled: data.privacyEnabled ?? false,
        ...(data.removePassword
          ? { passwordHash: null }
          : data.password
            ? { passwordHash: hashPassword(data.password) }
            : {}),
        changedBy: user.id, changeReason: 'Dashboard', updatedAt: new Date(),
      })
      .where(and(eq(links.id, data.id), owned))
      .returning()
    if (!row) throw new Error('Link not found')
    if (row.privacyEnabled) {
      await db.update(clicks)
        .set({ ip: null, city: null, userAgent: null })
        .where(eq(clicks.linkId, row.id))
    }
    await auditEvent({
      action: 'link.updated', actorUserId: user.id, targetType: 'link', targetId: row.id,
      headers: getRequestHeaders(),
    })
    return safeLink(row)
  })

export const deleteLink = createServerFn({ method: 'POST' })
  .validator((input: unknown) => ({ id: parseId(input) }))
  .handler(async ({ data }) => {
    const user = await requireEditor()
    const owned = personalLinks(user, 'delete')
    const [row] = await db
      .delete(links)
      .where(and(eq(links.id, data.id), owned))
      .returning({ id: links.id })
    if (!row) throw new Error('Link not found')
    await auditEvent({
      action: 'link.deleted', actorUserId: user.id, targetType: 'link', targetId: row.id,
      headers: getRequestHeaders(),
    })
    return { ok: true }
  })

export const bulkDeleteLinks = createServerFn({ method: 'POST' })
  .validator((input: unknown) => ({ ids: parseIds(input) }))
  .handler(async ({ data }) => {
    const user = await requireEditor()
    if (data.ids.length === 0) return { ok: true, count: 0 }
    const owned = personalLinks(user, 'delete')
    const rows = await db
      .delete(links)
      .where(and(inArray(links.id, data.ids), owned))
      .returning({ id: links.id })
    await auditEvent({
      action: 'link.bulk_deleted', actorUserId: user.id, targetType: 'link',
      headers: getRequestHeaders(), metadata: { ids: rows.map((row) => row.id) },
    })
    return { ok: true, count: rows.length }
  })

export const bulkExpireLinks = createServerFn({ method: 'POST' })
  .validator((input: unknown) => ({ ids: parseIds(input) }))
  .handler(async ({ data }) => {
    const user = await requireEditor()
    if (data.ids.length === 0) return { ok: true, count: 0 }
    const owned = personalLinks(user, 'edit')
    const rows = await db
      .update(links)
      .set({ expiresAt: new Date(), changedBy: user.id, changeReason: 'Bulk expiry', updatedAt: new Date() })
      .where(and(inArray(links.id, data.ids), owned))
      .returning({ id: links.id })
    await auditEvent({
      action: 'link.bulk_expired', actorUserId: user.id, targetType: 'link',
      headers: getRequestHeaders(), metadata: { ids: rows.map((row) => row.id) },
    })
    return { ok: true, count: rows.length }
  })

export interface BulkLinkUpdateInput {
  ids: string[]
  status?: 'active' | 'paused'
  startsAt?: string | null
  expiresAt?: string | null
  addTags?: string[]
  removeTags?: string[]
  ownerId?: string
}

export const bulkUpdateLinks = createServerFn({ method: 'POST' })
  .validator((input: unknown): BulkLinkUpdateInput => {
    const value = asObject(input)
    const ids = parseIds(input)
    if (value.status !== undefined && value.status !== 'active' && value.status !== 'paused') {
      throw new Error('Invalid status')
    }
    const parsed = parseLinkInput({
      ...(value.startsAt !== undefined ? { startsAt: value.startsAt } : {}),
      ...(value.expiresAt !== undefined ? { expiresAt: value.expiresAt } : {}),
      ...(value.status !== undefined ? { status: value.status } : {}),
    }, true)
    const addTags = normalizeTags(Array.isArray(value.addTags) ? value.addTags as string[] : [])
    const removeTags = normalizeTags(Array.isArray(value.removeTags) ? value.removeTags as string[] : [])
    if (value.ownerId !== undefined && (typeof value.ownerId !== 'string' || !value.ownerId)) {
      throw new Error('Invalid owner')
    }
    if (!parsed.status && parsed.startsAt === undefined && parsed.expiresAt === undefined && addTags.length === 0 && removeTags.length === 0 && !value.ownerId) {
      throw new Error('Choose at least one bulk change')
    }
    return { ids, ...parsed, addTags, removeTags, ownerId: value.ownerId as string | undefined }
  })
  .handler(async ({ data }) => {
    const actor = await requireEditor()
    if (data.ids.length === 0) return { ok: true, count: 0 }
    if (data.ownerId && actor.role !== 'admin') throw new Error('Only admins can transfer ownership')
    if (data.ownerId) {
      const [owner] = await db
        .select({ role: userTable.role, deactivatedAt: userTable.deactivatedAt })
        .from(userTable)
        .where(eq(userTable.id, data.ownerId))
      if (!owner) throw new Error('Owner not found')
      if (isGuest(owner)) throw new Error("Links can't be transferred to a guest account")
      if (owner.deactivatedAt) throw new Error("Links can't be transferred to a deactivated account")
    }
    const owned = personalLinks(actor, data.ownerId ? 'transfer' : 'edit')
    const rows = await db
      .select()
      .from(links)
      .where(and(inArray(links.id, data.ids), owned))

    const changes = await Promise.all(rows.map((row) => {
      const removed = new Set(data.removeTags)
      const tags = normalizeTags([...row.tags.filter((tag) => !removed.has(tag)), ...(data.addTags ?? [])])
      const startsAt = data.startsAt === undefined ? row.startsAt : data.startsAt ? new Date(data.startsAt) : null
      const expiresAt = data.expiresAt === undefined ? row.expiresAt : data.expiresAt ? new Date(data.expiresAt) : null
      if (startsAt && expiresAt && startsAt >= expiresAt) throw new Error(`/${row.code}: expiry must be after the scheduled start`)
      return db.update(links).set({
        ...(data.status ? { status: data.status } : {}),
        ...(data.startsAt !== undefined ? { startsAt } : {}),
        ...(data.expiresAt !== undefined ? { expiresAt } : {}),
        ...(data.ownerId ? { userId: data.ownerId } : {}),
        tags,
        changedBy: actor.id, changeReason: 'Bulk edit', updatedAt: new Date(),
      }).where(and(eq(links.id, row.id), owned)).returning({ id: links.id })
    }))
    const changed = changes.flat()
    await auditEvent({
      action: 'link.bulk_updated', actorUserId: actor.id, targetType: 'link',
      headers: getRequestHeaders(), metadata: { ids: changed.map((row) => row.id), ownerId: data.ownerId },
    })
    return { ok: true, count: changed.length }
  })

type ImportConflictMode = 'skip' | 'replace' | 'generate'

export const importLinks = createServerFn({ method: 'POST' })
  .validator((input: unknown) => {
    const value = asObject(input)
    if (!Array.isArray(value.rows) || value.rows.length === 0 || value.rows.length > 200) {
      throw new Error('Import between 1 and 200 links at a time')
    }
    if (value.conflict !== 'skip' && value.conflict !== 'replace' && value.conflict !== 'generate') {
      throw new Error('Invalid conflict mode')
    }
    return { rows: value.rows as unknown[], conflict: value.conflict as ImportConflictMode }
  })
  .handler(async ({ data }) => {
    const actor = await requireEditor()
    const gate = await hitLimit(`import:${actor.id}`, 3, 60 * 60 * 1000)
    if (!gate.allowed) throw new Error('Import limit reached — try again later')

    let created = 0
    let updated = 0
    let skipped = 0
    const errors: { row: number; message: string }[] = []
    for (let index = 0; index < data.rows.length; index += 1) {
      const raw = data.rows[index]
      try {
        const input = parseLinkInput(raw)
        let code = input.code ?? nanoid(7)
        let [existing] = await db.select({ id: links.id }).from(links).where(eq(links.code, code))
        if (existing && data.conflict === 'generate') {
          do {
            code = nanoid(7)
            ;[existing] = await db.select({ id: links.id }).from(links).where(eq(links.code, code))
          } while (existing)
        }
        if (existing && data.conflict === 'skip') {
          skipped += 1
          continue
        }
        const values = {
          url: input.url,
          code,
          title: input.title ?? null,
          tags: normalizeTags(input.tags),
          status: input.status ?? 'active',
          startsAt: input.startsAt ? new Date(input.startsAt) : null,
          expiresAt: input.expiresAt ? new Date(input.expiresAt) : null,
          expiredRedirectUrl: input.expiredRedirectUrl ?? null,
          maxClicks: input.maxClicks ?? null,
          privacyEnabled: input.privacyEnabled ?? false,
          ...(input.password ? { passwordHash: hashPassword(input.password) } : {}),
          changedBy: actor.id, changeReason: 'CSV import', updatedAt: new Date(),
        }
        if (existing) {
          const [replaced] = await db.update(links).set(values)
            .where(personalLinkById(existing.id, actor, 'edit')).returning({ id: links.id })
          if (!replaced) {
            skipped += 1
            errors.push({ row: index + 2, message: `/${code} belongs to another user` })
            continue
          }
          if (input.privacyEnabled) {
            await db.update(clicks)
              .set({ ip: null, city: null, userAgent: null })
              .where(eq(clicks.linkId, existing.id))
          }
          updated += 1
        } else {
          await db.insert(links).values({ id: nanoid(), userId: actor.id, ...values })
          created += 1
        }
      } catch (error) {
        errors.push({ row: index + 2, message: error instanceof Error ? error.message : 'Invalid row' })
      }
    }
    await auditEvent({
      action: 'link.imported', actorUserId: actor.id, targetType: 'link', headers: getRequestHeaders(),
      metadata: { created, updated, skipped, errors: errors.length },
    })
    return { created, updated, skipped, errors }
  })

// ---------- analytics ----------

/**
 * The link with this code if the current user may view it. Invalid, unknown,
 * and other users' codes all throw notFound() so existence isn't leaked.
 */
async function viewableLink(rawCode: string, action: 'stats' | 'log') {
  const user = await requireUser()
  let code: string
  try {
    code = validateCode(rawCode)
  } catch {
    throw notFound()
  }
  const owned = personalLinks(user, action)
  const [link] = await db
    .select()
    .from(links)
    .where(and(eq(links.code, code), owned))
  if (!link) throw notFound()
  return { link, user }
}

export const getLinkStats = createServerFn({ method: 'GET' })
  .validator((input: unknown) => {
    const value = asObject(input)
    return {
      code: typeof value.code === 'string' ? value.code : '',
      days: typeof value.days === 'number' && Number.isFinite(value.days) ? value.days : undefined,
    }
  })
  .handler(async ({ data }) => {
    const { link } = await viewableLink(data.code, 'stats')
    const days = Math.min(Math.max(data.days ?? 30, 1), 365)
    const now = new Date()
    const [stats, previous, changes] = await Promise.all([
      getClickStats(link.id, days, now), previousClicks(link.id, days, now),
      db.select({ day: sql<string>`to_char(${revisions.createdAt},'YYYY-MM-DD')` })
        .from(revisions).where(and(eq(revisions.linkId, link.id), sql`${revisions.revision} > 1`,
          sql`${revisions.createdAt} >= ${seriesStart(days, now).toISOString()}::timestamp`)),
    ])
    const { country, referrer, browser, os, device } = stats.breakdowns

    return {
      link: safeLink(link),
      changedDays: [...new Set(changes.map(row => row.day))],
      series: compareDays(stats.series, previous),
      byCountry: country,
      byReferrer: referrer.slice(0, 12),
      byBrowser: browser.slice(0, 8),
      byOs: os.slice(0, 8),
      byDevice: device.slice(0, 8),
      human: stats.human,
      bots: stats.bots,
      uniqueVisitors: stats.uniqueVisitors,
      outcomes: stats.outcomes,
    }
  })

export const CLICK_LOG_PAGE_SIZE = 25

/** A page of the link's click log, newest first. Pass the previous page's `nextCursor` to continue. */
export const getClickLog = createServerFn({ method: 'GET' })
  .validator((input: unknown) => {
    const value = asObject(input)
    return {
      code: typeof value.code === 'string' ? value.code : '',
      filter: parseClickLogFilter(value),
      cursor: parseClickLogCursor(value.cursor),
    }
  })
  .handler(async ({ data }) => {
    const { link, user } = await viewableLink(data.code, 'log')
    const page = await queryClickLog(link.id, data.filter, data.cursor, CLICK_LOG_PAGE_SIZE)
    // Guest credentials are shared, so visitors' IPs and user agents stay private.
    return isGuest(user) ? { ...page, clicks: page.clicks.map(withoutPersonalData) } : page
  })

export const getOverview = createServerFn({ method: 'GET' })
  .validator(dashboardScope)
  .handler(async ({ data }) => {
    const user = await requireUser()
    const owned = and(
      personalLinks(user, 'stats'),
      user.role === 'admin' && !data ? eq(links.userId, user.id) : undefined,
    )
    const start = seriesStart(30).toISOString().slice(0, 10)
    // Group once across visible links. Never issue one query per row.
    const { rows } = await db.execute<{
      id: string | null
      bucket: number
      count: number
      bots: number
      visitors: number
    }>(sql`
    select ${clicks.linkId} as id, ${clicks.timestamp}::date - ${start}::date as bucket,
      count(*)::int as count, count(*) filter (where ${clicks.isBot})::int as bots,
      count(distinct ${clicks.visitorHash}) filter (where not ${clicks.isBot})::int as visitors
    from ${clicks} join ${links} on ${links.id} = ${clicks.linkId}
    where ${clicks.timestamp} >= ${start}::timestamp and ${clicks.outcome} = 'redirected' and ${owned}
    group by grouping sets ((1, 2), ())`)
    const totals = rows.find((row) => row.id === null)
    const daily: number[] = Array(30).fill(0)
    const trends = new Map<string, number[]>()
    for (const { id, bucket, count } of rows) {
      if (!id || bucket < 0 || bucket >= daily.length) continue
      daily[bucket] += count
      const values = trends.get(id) ?? Array(30).fill(0)
      values[bucket] = count
      trends.set(id, values)
    }
    return {
      daily,
      trends: Object.fromEntries(trends),
      clicks30d: totals?.count ?? 0,
      bots30d: totals?.bots ?? 0,
      unique30d: totals?.visitors ?? 0,
    }
  })

// ---------- api keys ----------

export const createApiKey = createServerFn({ method: 'POST' })
  .validator((input: unknown) => {
    if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Invalid input')
    const value = input as Record<string, unknown>
    if (typeof value.name !== 'string' || !value.name.trim() || value.name.length > 100) throw new Error('Name is required')
    const expiresInDays = value.expiresInDays === undefined ? 90 : Number(value.expiresInDays)
    if (!Number.isInteger(expiresInDays) || expiresInDays < 1 || expiresInDays > 365) {
      throw new Error('Expiry must be between 1 and 365 days')
    }
    const scopes = value.scopes === undefined ? [...API_SCOPES] : value.scopes
    if (!Array.isArray(scopes) || scopes.length === 0 || scopes.some((scope) => !API_SCOPES.includes(scope as ApiScope))) {
      throw new Error('Select at least one valid API scope')
    }
    return { organizationId: typeof value.organizationId === 'string' ? value.organizationId : null, name: value.name, expiresInDays, scopes: [...new Set(scopes)] as ApiScope[] }
  })
  .handler(async ({ data }) => {
    const user = await requireEditor()
    if (!await credentialAllowed(user.id, data.organizationId)) throw new Error('Workspace unavailable')
    const [{ value: keyCount }] = await db
      .select({ value: sql<number>`count(*)::int` })
      .from(apiKeys)
      .where(eq(apiKeys.userId, user.id))
    if (keyCount >= 20) throw new Error('Delete an existing API key before creating another')
    const { key, keyHash, keyPrefix } = generateApiKey()
    const expiresAt = new Date(Date.now() + data.expiresInDays * 24 * 60 * 60 * 1000)
    const [row] = await db
      .insert(apiKeys)
      .values({
        id: nanoid(), name: data.name.trim(), keyHash, keyPrefix, userId: user.id,
        scopes: data.scopes, organizationId: data.organizationId, expiresAt,
      })
      .returning()
    await auditEvent({
      action: 'api_key.created', actorUserId: user.id, targetType: 'api_key', targetId: row.id,
      headers: getRequestHeaders(), metadata: { expiresInDays: data.expiresInDays },
    })
    // Plaintext key is returned once and never stored.
    return { id: row.id, name: row.name, key }
  })

export const deleteApiKey = createServerFn({ method: 'POST' })
  .validator((input: unknown) => {
    if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Invalid input')
    const id = (input as Record<string, unknown>).id
    if (typeof id !== 'string' || !id || id.length > 128) throw new Error('Invalid API key')
    return { id }
  })
  .handler(async ({ data }) => {
    const user = await requireEditor()
    await db.delete(apiKeys).where(and(eq(apiKeys.id, data.id), eq(apiKeys.userId, user.id)))
    await auditEvent({
      action: 'api_key.deleted', actorUserId: user.id, targetType: 'api_key', targetId: data.id,
      headers: getRequestHeaders(),
    })
    return { ok: true }
  })
