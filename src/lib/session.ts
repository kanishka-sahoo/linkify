import { createServerFn } from '@tanstack/react-start'
import { getRequestHeaders } from '@tanstack/react-start/server'
import { auth } from './auth'
import { db } from './db'
import { user } from './schema'
import { count } from 'drizzle-orm'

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
  if (session) return { saml, oidc, needsSetup: false, user: session.user, shortBase }
  const [{ value }] = await db.select({ value: count() }).from(user)
  return { saml, oidc, needsSetup: value === 0, user: null, shortBase }
})
