/**
 * Link operations for API-key callers (the REST API and the MCP server), so
 * both apply the same validation, ownership, rate limits, and audit logging.
 */
import { nanoid } from 'nanoid'
import { and, desc, eq, gte, sql } from 'drizzle-orm'
import { db } from './db'
import { clicks, links } from './schema'
import { hashPassword } from './keys'
import { hitLimit } from './ratelimit'
import { auditEvent } from './audit'
import { parseLinkInput, credentialLink } from './link-domain'
import { canWritePersonalLinks, scopedLinkById, scopedLinks, type Actor } from './link-access'

export { scopedLinkById, scopedLinks, type Actor } from './link-access'

/** How a write arrived, for the audit log: `api.link.created`, `mcp.link.created`, … */
export interface WriteContext {
  via: 'api' | 'mcp' | 'dashboard'
  keyId: string
  headers: Headers
}

/** A failure the caller should report to the client, with its HTTP status. */
export class LinkError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly retryAfterSec?: number,
  ) {
    super(message)
  }
}

const CREATE_LIMIT = 30
const CREATE_WINDOW_MS = 60 * 60 * 1000

function parse<T>(fn: () => T) {
  try {
    return fn()
  } catch (err) {
    throw new LinkError(err instanceof Error ? err.message : 'Invalid input', 400)
  }
}

export async function createLinkAs(actor: Actor, input: unknown, ctx: WriteContext) {
  if (!canWritePersonalLinks(actor)) throw new LinkError('Forbidden', 403)
  const teamId =
    actor.organizationId &&
    input &&
    typeof input === 'object' &&
    'teamId' in input &&
    typeof input.teamId === 'string' &&
    input.teamId
      ? input.teamId
      : null
  if (actor.organizationId != null) {
    const { rows } = await db.execute(sql`select 1 from active_members where organization_id=${actor.organizationId}
      and user_id=${actor.id} and role <> 'guest'
      and (${teamId}::text is null or exists(select from team_members where team_id=${teamId}
        and organization_id=${actor.organizationId} and user_id=${actor.id} and role in ('editor','lead')))`)
    if (!rows.length) throw new LinkError('Forbidden', 403)
  }
  const body = parse(() => parseLinkInput(input))
  const code = body.code ?? nanoid(7)
  const [existing] = await db.select({ id: links.id }).from(links).where(eq(links.code, code))
  if (existing) throw new LinkError(`code "${code}" is already taken`, 409)

  const { allowed, retryAfterSec } = await hitLimit(`create:${actor.id}`, CREATE_LIMIT, CREATE_WINDOW_MS)
  if (!allowed) {
    throw new LinkError('Rate limit reached — link creation is capped at 30/hour', 429, retryAfterSec)
  }

  const [row] = await db
    .insert(links)
    .values({
      id: nanoid(),
      code,
      url: body.url,
      title: body.title ?? null,
      tags: body.tags ?? [],
      status: body.status ?? 'active',
      startsAt: body.startsAt ? new Date(body.startsAt) : null,
      expiresAt: body.expiresAt ? new Date(body.expiresAt) : null,
      expiredRedirectUrl: body.expiredRedirectUrl ?? null,
      maxClicks: body.maxClicks ?? null,
      privacyEnabled: actor.organizationId ? true : (body.privacyEnabled ?? false),
      passwordHash: body.password ? hashPassword(body.password) : null,
      userId: actor.organizationId ? null : actor.id,
      organizationId: actor.organizationId,
      creatorId: actor.id,
      teamId,
      stewardId: actor.organizationId && !teamId ? actor.id : null,
      audience: actor.organizationId ? 'members' : 'private',
      changedBy: actor.id,
      changeReason: ctx.via,
    })
    .returning()
  await auditEvent({
    action: `${ctx.via}.link.created`,
    actorUserId: actor.id,
    targetType: 'link',
    targetId: row.id,
    organizationId: actor.organizationId,
    headers: ctx.headers,
    metadata: { keyId: ctx.keyId },
  })
  return credentialLink(row)
}

/** Partial update: only fields present in `input` change; `password: null` removes protection. */
export async function updateLinkAs(actor: Actor, id: string, input: unknown, ctx: WriteContext) {
  const body = parse(() => parseLinkInput(input, true))
  const raw = input as Record<string, unknown>
  const [current] = await db
    .select()
    .from(links)
    .where(scopedLinkById(id, actor, 'edit'))
  if (!current) throw new LinkError('Not found', 404)
  if (
    actor.organizationId &&
    (await db.execute(sql`select from links where id=${id} and protected_link(links)`)).rows.length
  )
    throw new LinkError('Protected link. Use a reviewed change set', 409)
  if (body.code) {
    const [conflict] = await db
      .select({ id: links.id })
      .from(links)
      .where(and(eq(links.code, body.code), sql`${links.id} != ${id}`))
    if (conflict) throw new LinkError(`code "${body.code}" is already taken`, 409)
  }
  if (actor.organizationId && ('privacyEnabled' in raw || 'password' in raw || 'code' in raw)) {
    throw new LinkError('Use workspace controls for protected settings', 403)
  }
  const has = (field: string) => Object.hasOwn(raw, field)
  const startsAt = has('startsAt') ? (body.startsAt ? new Date(body.startsAt) : null) : current.startsAt
  const expiresAt = has('expiresAt') ? (body.expiresAt ? new Date(body.expiresAt) : null) : current.expiresAt
  if (startsAt && expiresAt && startsAt >= expiresAt) {
    throw new LinkError('Expiry must be after the scheduled start', 400)
  }
  const [row] = await db
    .update(links)
    .set({
      ...(has('url') ? { url: body.url } : {}),
      ...(has('code') ? { code: body.code } : {}),
      ...(has('title') ? { title: body.title ?? null } : {}),
      ...(has('tags') ? { tags: body.tags ?? [] } : {}),
      ...(has('status') ? { status: body.status } : {}),
      ...(has('startsAt') ? { startsAt } : {}),
      ...(has('expiresAt') ? { expiresAt } : {}),
      ...(has('expiredRedirectUrl') ? { expiredRedirectUrl: body.expiredRedirectUrl ?? null } : {}),
      ...(has('maxClicks') ? { maxClicks: body.maxClicks ?? null } : {}),
      ...(has('privacyEnabled') ? { privacyEnabled: body.privacyEnabled ?? false } : {}),
      ...(has('password') ? { passwordHash: body.password ? hashPassword(body.password) : null } : {}),
      changedBy: actor.id,
      changeReason: ctx.via,
      updatedAt: new Date(),
    })
    .where(scopedLinkById(id, actor, 'edit'))
    .returning()
  if (!row) throw new LinkError('Not found', 404)
  if (row.privacyEnabled && has('privacyEnabled')) {
    await db.update(clicks).set({ ip: null, city: null, userAgent: null }).where(eq(clicks.linkId, row.id))
  }
  await auditEvent({
    action: `${ctx.via}.link.updated`,
    actorUserId: actor.id,
    targetType: 'link',
    targetId: row.id,
    organizationId: actor.organizationId,
    headers: ctx.headers,
    metadata: { keyId: ctx.keyId },
  })
  return credentialLink(row)
}

export async function deleteLinkAs(actor: Actor, id: string, ctx: WriteContext) {
  if (
    actor.organizationId &&
    (
      await db.execute(
        sql`select from links where id=${id} and ${scopedLinkById(id, actor, 'delete')} and protected_link(links)`,
      )
    ).rows.length
  )
    throw new LinkError('Protected link. Remove protection before deletion', 409)
  const [row] = await db
    .delete(links)
    .where(
      and(
        scopedLinkById(id, actor, 'delete'),
        actor.organizationId ? sql`'manage'=any(link_rights(links,${actor.id}))` : undefined,
      ),
    )
    .returning({ id: links.id })
  if (!row) throw new LinkError('Not found', 404)
  await auditEvent({
    action: `${ctx.via}.link.deleted`,
    actorUserId: actor.id,
    targetType: 'link',
    targetId: row.id,
    organizationId: actor.organizationId,
    headers: ctx.headers,
    metadata: { keyId: ctx.keyId },
  })
  return { ok: true }
}

/** Link count, 30-day click totals, and top links across everything the actor can see. */
export async function overviewFor(actor: Actor) {
  const owned = scopedLinks(actor, 'stats')
  const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)
  const [linkCount] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(links)
    .where(owned)
  // Even instance admins only see personal totals through legacy credentials.
  const inRange = and(gte(clicks.timestamp, since), eq(clicks.outcome, 'redirected'))
  const [clickTotals] = await db
    .select({
      total: sql<number>`count(*)::int`,
      bots: sql<number>`count(*) filter (where ${clicks.isBot})::int`,
      unique: sql<number>`count(distinct ${clicks.visitorHash}) filter (where not ${clicks.isBot})::int`,
    })
    .from(clicks)
    .innerJoin(links, eq(clicks.linkId, links.id))
    .where(and(inRange, owned))
  const topLinks = await db
    .select({ code: links.code, title: links.title, clicks: links.clickCount })
    .from(links)
    .where(owned)
    .orderBy(desc(links.clickCount))
    .limit(5)
  return {
    linkCount: linkCount.count,
    clicks30d: clickTotals.total,
    bots30d: clickTotals.bots,
    unique30d: clickTotals.unique,
    topLinks,
  }
}
