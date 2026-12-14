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
    const headers = getRequestHeaders()
    const [spaces, rawDeviceSessions] = await Promise.all([
      session.user.role === 'guest' ||
      session.user.mustChangePassword ||
      ((session.user.role === 'admin' || session.user.mustEnrollTwoFactor) && !session.user.twoFactorEnabled)
        ? Promise.resolve([])
        : db
            .execute<{ id: string; name: string; role: string }>(
              sql`select o.id,o.name,m.role from organizations o join active_members m on m.organization_id=o.id where m.user_id=${session.user.id} order by lower(o.name),o.id`,
            )
            .then((r) => r.rows),
      auth.api.listDeviceSessions({ headers }).catch(() => []),
    ])
    const seen = new Set<string>()
    const deviceAccounts: {
      sessionToken: string
      userId: string
      name: string
      email: string
      role: string
      current: boolean
    }[] = []
    for (const entry of rawDeviceSessions) {
      const u = entry.user as typeof session.user
      if (u.deactivatedAt || seen.has(u.id)) continue
      seen.add(u.id)
      deviceAccounts.push({
        sessionToken: entry.session.token,
        userId: u.id,
        name: u.name,
        email: u.email,
        role: u.role,
        current: u.id === session.user.id,
      })
    }
    if (!seen.has(session.user.id)) {
      deviceAccounts.unshift({
        sessionToken: session.session.token,
        userId: session.user.id,
        name: session.user.name,
        email: session.user.email,
        role: session.user.role,
        current: true,
      })
    }
    return {
      saml,
      oidc,
      needsSetup: false,
      user: session.user,
      sessionToken: session.session.token,
      shortBase,
      spaces,
      deviceAccounts,
    }
  }
  const enabled =
    (saml || oidc) &&
    !!(
      await db.execute(sql`select from organizations where id=${process.env.SCIM_ORG_ID} and identity and integrations`)
    ).rows.length
  const [{ value }] = await db.select({ value: count() }).from(user)
  return {
    saml: saml && enabled,
    oidc: oidc && enabled,
    needsSetup: value === 0,
    user: null,
    sessionToken: null,
    shortBase,
    spaces: [],
    deviceAccounts: [],
  }
})
