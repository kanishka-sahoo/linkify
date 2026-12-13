import { isDeepStrictEqual } from 'node:util'
import { impact } from './discovery.server'
import { getTableColumns, sql, and, eq, inArray } from 'drizzle-orm'
import { nanoid } from 'nanoid'
import { db } from './db'
import { changeSets, links, type Link } from './schema'
import { scopedLinks, type Actor } from './link-access'
import { manifest } from './manifest'
import { parseRules, routeDecision, type Rule, type Context } from './routing'
import { validateUrl, evaluateRedirect } from './link-domain'
import { hitLimit } from './ratelimit'
import { auditEvent } from './audit'

export function own(actor: Actor) {
  return actor.organizationId ? eq(links.organizationId, actor.organizationId) : eq(links.userId, actor.id)
}
export function snapshot(l: Link) {
  return {
    url: l.url,
    title: l.title,
    rules: l.rules as Rule[],
    code: l.code,
    key: l.managedKey,
    status: l.status,
    expiresAt: l.expiresAt?.toISOString() ?? null,
    fallback: l.expiredRedirectUrl,
  }
}
type Config = ReturnType<typeof snapshot>
type Item = { id: string; revision: number; before: Config; after: Config; retire: boolean }
type Draft = { id: string; revision?: number; url?: string; rules?: unknown; title?: string }
export async function plan(
  actor: Actor,
  input: {
    credential?: string
    expected?: string
    reason?: string
    schedule?: string
    manifest?: string
    environment?: string
    edits?: Draft[]
    simulate: boolean
    context?: Context
    at?: string
    passwordVerified?: boolean
  },
) {
  const environment = input.environment || 'production'
  const desired = input.manifest ? manifest(input.manifest, environment) : null
  const edits = input.edits ?? []
  if (!desired && (!Array.isArray(edits) || !edits.length || edits.length > 100)) throw Error('Provide 1–100 edits')
  const current = await db
    .select()
    .from(links)
    .where(
      and(
        own(actor),
        scopedLinks(actor, 'edit'),
        desired
          ? inArray(
              links.managedKey,
              desired.map((d) => d.key),
            )
          : inArray(
              links.id,
              edits.map((d) => d.id),
            ),
      ),
    )
  const items: Item[] = []
  if (desired) {
    for (const d of desired) {
      const row = current.find((l) => l.managedKey === d.key)
      if (input.expected !== undefined && Number(input.expected) !== (row?.revision ?? 0))
        throw Error('Managed link changed. Refresh or import first.')
      if (!row) {
        if (d.retire) throw Error('Cannot retire an unmanaged link')
        const after = { ...d, status: 'active', fallback: null }
        items.push({ id: nanoid(), revision: 0, after, before: { ...after, status: 'paused' }, retire: false })
      } else {
        const before = snapshot(row)
        if (before.code !== d.code) throw Error('Managed code drift. Reconcile the code first.')
        const after = d.retire
          ? { ...before, status: 'paused', fallback: null }
          : { ...before, url: d.url, title: d.title, expiresAt: d.expiresAt, rules: d.rules, status: 'active' }
        items.push({ id: row.id, revision: row.revision, before, after, retire: d.retire })
      }
    }
  } else {
    for (const d of edits) {
      const row = current.find((l) => l.id === d.id)
      if (!row) throw Error('Link unavailable')
      if (d.revision !== undefined && d.revision !== row.revision) throw Error('Stale link. Reload before editing.')
      const before = snapshot(row)
      const after = {
        ...before,
        url: d.url === undefined || d.url === before.url ? before.url : validateUrl(d.url),
        rules: d.rules === undefined ? before.rules : parseRules(d.rules),
        title: d.title === undefined ? before.title : String(d.title).slice(0, 200),
      }
      items.push({ id: row.id, revision: row.revision, before, after, retire: false })
    }
  }
  if (
    new Set(items.map((i) => i.id)).size !== items.length ||
    new Set(items.map((i) => i.after.code)).size !== items.length
  )
    throw Error('Duplicate change targets')
  const previews = previewItems(actor, items, current, input)
  const changes = items.filter((i) => !i.revision || !isDeepStrictEqual(i.before, i.after))
  const dependencies = await impact(
    actor,
    current.map((l) => l.id),
    false,
  )
  if (!changes.length || input.simulate) return { changes, previews, dependencies }
  if (changes.some((i) => i.revision === 0) && !(await hitLimit('deploy:' + actor.id, 10, 3600000)).allowed)
    throw Error('Deployment limit reached')
  const scheduledAt = input.schedule ? new Date(input.schedule) : null
  if (scheduledAt && !(scheduledAt > new Date())) throw Error('Choose a future publication time')
  const id = nanoid()
  await db.insert(changeSets).values({
    id,
    scheduledAt,
    reason: input.reason?.trim().slice(0, 300),
    credential: input.credential || null,
    items: changes,
    actor: actor.id,
    organizationId: actor.organizationId,
    environment,
  })
  return { id, changes, previews, dependencies }
}
export async function apply(actor: Actor, id: string, undo: boolean) {
  const { rows } = await db.execute(
    sql`select apply_changes(${id},${actor.id},${actor.organizationId ?? null},${undo}) as affected`,
  )
  await auditEvent({
    actorUserId: actor.id,
    organizationId: actor.organizationId,
    targetType: 'change_set',
    targetId: id,
    action: undo ? 'changes.rollback' : 'changes.apply',
  })
  return rows[0]
}
export async function recentPlans(actor: Actor) {
  const org = actor.organizationId
  return (
    await db.execute(sql`select id,environment,created_at,applied_at,reverted_at,scheduled_at,reason,failure,actor,reviewer,approved_at,needs_review(p) required,jsonb_array_length(items) as total from change_sets p
  where cancelled_at is null and organization_id is not distinct from ${org ?? null} and (actor=${actor.id} or may_review(p,${actor.id})) order by created_at desc limit 30`)
  ).rows
}

export async function inspectPlan(actor: Actor, id: string, context: Context = {}, at?: string) {
  const [draft] = await db
    .select({
      ...getTableColumns(changeSets),
      stamp: sql<string>`encode(sha256(convert_to(jsonb_build_array(items,scheduled_at,reason)::text,'UTF8')),'hex')`,
    })
    .from(changeSets)
    .where(
      and(
        eq(changeSets.id, id),
        sql`(actor=${actor.id} or may_review(change_sets,${actor.id}))`,
        sql`organization_id is not distinct from ${actor.organizationId ?? null}`,
      ),
    )
  if (!draft) throw Error('Draft unavailable')
  const changes = draft.items as Item[]
  const dependencies = await impact(
    actor,
    changes.filter((i) => i.revision || draft.appliedAt).map((i) => i.id),
    false,
  )
  if (dependencies.length !== changes.filter((i) => i.revision || draft.appliedAt).length) throw Error('Access changed')
  const current = await db
    .select()
    .from(links)
    .where(
      and(
        scopedLinks(actor, 'edit'),
        inArray(
          links.id,
          changes.map((c) => c.id),
        ),
      ),
    )
  const previews = previewItems(actor, changes, current, { context, at })
  return { changes, dependencies, previews, stamp: draft.stamp }
}

function previewItems(
  actor: Actor,
  items: Item[],
  current: Link[],
  input: { at?: string; context?: Context; passwordVerified?: boolean },
) {
  const now = input.at ? new Date(input.at) : new Date()
  if (!Number.isFinite(now.getTime())) throw Error('Invalid simulation time')
  return items.map((i) => {
    const l = current.find((l) => l.id === i.id)
    const cfg = i.after
    const backed = l?.usingBackup && l.url === cfg.url && l.backupUrl
    const decision = evaluateRedirect(
      {
        url: backed || cfg.url,
        status: cfg.status,
        expiresAt: cfg.expiresAt ? new Date(cfg.expiresAt) : null,
        startsAt: l?.startsAt ?? null,
        maxClicks: l?.maxClicks ?? null,
        clickCount: l?.clickCount ?? 0,
        passwordHash: l?.passwordHash ?? null,
        expiredRedirectUrl: cfg.fallback,
      },
      { allowed: true, passwordVerified: input.passwordVerified === true },
      now,
    )
    const c = input.context ?? {}
    return {
      code: cfg.code,
      assumption: 'Authorized visitor',
      ...(decision.state === 'redirect'
        ? backed
          ? { url: backed, trace: ['Active backup'] }
          : routeDecision(
              cfg.url,
              cfg.rules,
              {
                ...c,
                returning:
                  l?.privacyEnabled || (!l && actor.organizationId) || process.env.ROUTING_RETURNING !== 'on'
                    ? undefined
                    : c.returning,
              },
              now,
            )
        : decision),
    }
  })
}
