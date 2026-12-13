import { createServerFn } from '@tanstack/react-start'
import { getRequestHeaders } from '@tanstack/react-start/server'
import { auth } from './auth'
import { db } from './db'
import { user } from './schema'
import { count, sql } from 'drizzle-orm'

/**
 * One round trip that answers both routing questions every page asks:
 * is first-run setup needed, and who is signed in. Replaces separate
 * needsSetup() + getSession() calls in route beforeLoad hooks.
 */
export const getBootstrap = createServerFn({ method: 'GET' }).handler(async () => {
  const session = await auth.api.getSession({ headers: getRequestHeaders() })
  // A valid session proves at least one user exists — skip the count query.
  const shortBase = process.env.APP_BASE_URL?.replace(/\/$/, '')
  const saml = !!(
    process.env.SAML_ENTRY_POINT?.startsWith('https://') &&
    process.env.SAML_ISSUER &&
    process.env.SAML_CERT &&
    process.env.SCIM_ORG_ID &&
    shortBase?.startsWith('https://')
  )
  const oidc = !!(
    process.env.OIDC_ISSUER &&
    process.env.OIDC_CLIENT_ID &&
    process.env.OIDC_CLIENT_SECRET &&
    process.env.OIDC_JWKS_URL &&
    process.env.SCIM_ORG_ID
  )
  if (session) {
    const spaces =
      session.user.role === 'guest' ||
      session.user.mustChangePassword ||
      (session.user.role === 'admin' && !session.user.twoFactorEnabled)
        ? []
        : (
            await db.execute<{ id: string; name: string; role: string }>(
              sql`select o.id,o.name,m.role from organizations o join active_members m on m.organization_id=o.id where m.user_id=${session.user.id} order by lower(o.name),o.id`,
            )
          ).rows
    return { saml, oidc, needsSetup: false, user: session.user, shortBase, spaces }
  }
  const enabled =
    (saml || oidc) &&
    !!(
      await db.execute(sql`select from organizations where id=${process.env.SCIM_ORG_ID} and identity and integrations`)
    ).rows.length
  const [{ value }] = await db.select({ value: count() }).from(user)
  return { saml: saml && enabled, oidc: oidc && enabled, needsSetup: value === 0, user: null, shortBase, spaces: [] }
})
