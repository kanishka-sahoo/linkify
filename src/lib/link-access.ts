import { and, eq, isNull, sql, type SQL } from 'drizzle-orm'
import { guestAccess, links } from './schema.ts'

export type Actor = { id: string; role: string; organizationId?: string | null }
export type LinkAction = 'view' | 'stats' | 'log' | 'export' | 'edit' | 'delete' | 'transfer'

const personalActions: Record<LinkAction, readonly string[]> = {
  view: ['admin', 'user', 'guest'],
  stats: ['admin', 'user', 'guest'],
  log: ['admin', 'user', 'guest'],
  export: ['admin', 'user', 'guest'],
  edit: ['admin', 'user'],
  delete: ['admin', 'user'],
  transfer: ['admin'],
}

export function canWritePersonalLinks(actor: Actor) {
  return actor.role === 'admin' || actor.role === 'user'
}

// Personal sessions and existing credentials never select an organization.
// Always return a predicate, including for instance admins and unknown roles.
export function personalLinks(actor: Actor, action: LinkAction): SQL {
  if (actor.organizationId != null) return sql`false`
  if (!personalActions[action].includes(actor.role)) return sql`false`
  const personal = isNull(links.organizationId)
  if (actor.role === 'admin') return personal
  if (actor.role === 'user') {
    return and(personal, eq(links.userId, actor.id))!
  }
  if (actor.role === 'guest') {
    // Guest log and CSV handlers additionally redact personal data.
    return and(personal, sql`${links.userId} in (
      select ${guestAccess.ownerId} from ${guestAccess} where ${guestAccess.guestId} = ${actor.id}
    )`)!
  }
  return sql`false`
}

export function personalLinkById(id: string, actor: Actor, action: LinkAction) {
  return and(eq(links.id, id), personalLinks(actor, action))
}

export type WorkspaceAction = LinkAction | 'open' | 'manage'

export function organizationLinks(actor: Actor, organizationId: string, action: WorkspaceAction): SQL {
  if (!organizationId || (actor.role !== 'user' && actor.role !== 'admin')) return sql`false`
  return and(eq(links.organizationId, organizationId),
    sql`${action} = any(link_rights(links, ${actor.id}))`)!
}

export function scopedLinks(actor: Actor, action: LinkAction) {
  return actor.organizationId == null ? personalLinks(actor, action) : organizationLinks(actor, actor.organizationId, action)
}

export function scopedLinkById(id: string, actor: Actor, action: LinkAction) {
  return and(eq(links.id, id), scopedLinks(actor, action))
}
