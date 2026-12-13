import { sql } from 'drizzle-orm'
import { db } from './db'

export async function credentialWorkspaces(userId: string) {
  const { rows } = await db.execute<{ id: string; name: string }>(sql`
    select o.id,o.name from organizations o join active_members m on m.organization_id=o.id
    where m.user_id=${userId} and m.role <> 'guest' and o.integrations order by o.name`)
  return rows
}

export async function credentialAllowed(userId: string, organizationId?: string | null) {
  if (organizationId == null) return true
  return (await credentialWorkspaces(userId)).some((org) => org.id === organizationId)
}
