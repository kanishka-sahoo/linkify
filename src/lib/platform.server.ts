import { sql, type SQL } from 'drizzle-orm'
import { getRequestHeaders } from '@tanstack/react-start/server'
import { resolveTxt } from 'node:dns/promises'
import { db } from './db'
import { auth } from './auth'
import { accountRestriction, isGuest } from './account-policy'
export async function rows<T extends Record<string, unknown> = Record<string, any>>(q: SQL) {
  return (await db.execute<T>(q)).rows
}
export function need(value: unknown, message = 'Access denied'): asserts value {
  if (!value) throw Error(message)
}
export function str(value: unknown, max = 120, optional = false) {
  need(typeof value === 'string' && value.length <= max && (optional || value.trim()), 'Check the required fields')
  return value.trim()
}
export async function actor(headers = getRequestHeaders()) {
  const s = await auth.api.getSession({ headers })
  need(s && !accountRestriction(s.user) && !isGuest(s.user))
  return s.user
}
export async function scope(org?: string, headers?: Headers) {
  const u = await actor(headers)
  const [m] = org
    ? await rows(
        sql`select role,analytics from active_members m join organizations o on o.id=m.organization_id where m.user_id=${u.id} and o.id=${org} and role<>'guest'`,
      )
    : []
  need(!org || m)
  const admin = !org || ['owner', 'admin'].includes(m.role)
  return {
    uid: u.id,
    org: org || null,
    admin,
    analytics: !org || !!m.analytics,
    access: (permission = 'view') =>
      org
        ? sql`l.organization_id=${org} and ${permission}=any(link_rights(l,${u.id}))`
        : sql`l.organization_id is null and l.user_id=${u.id}`,
  }
}
export function domain(value: unknown) {
  const name = str(value, 253).toLowerCase()
  need(
    /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(name) &&
      !name.endsWith('.local') &&
      name !== new URL(process.env.APP_BASE_URL || 'http://localhost').hostname,
    'Use a separate public domain',
  )
  return name
}
export async function verifyDomain(host: string, code: string) {
  const records = await resolveTxt('_linkify.' + domain(host)).catch(() => [])
  need(
    records.some((r) => r.join('') === code),
    'DNS TXT challenge not found',
  )
}
export const liveOwner = sql`exists(select from "user" u where u.id=a.owner and u.deactivated_at is null and u.role<>'guest' and not u.must_change_password and ((u.role<>'admin' and not u.must_enroll_two_factor) or u.two_factor_enabled)) and (a.org is null or exists(select from active_members m where m.user_id=a.owner and m.organization_id=a.org and m.role<>'guest' and (a.kind not in ('site','alias') or m.role in ('owner','admin'))))`
export const collection = sql`(a.org is null or exists(select from organizations where id=a.org and analytics))`
