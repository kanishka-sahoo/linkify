import { createFileRoute } from '@tanstack/react-router'
import { auth } from '~/lib/auth'
import { accountRestriction, isGuest } from '~/lib/account-policy'
import { resolveApiKey } from '~/lib/keys'
import { json } from '~/lib/api-response'
import { readJsonLimited } from '~/lib/http'
import { command } from '~/lib/operations.server'
import { LinkError } from '~/lib/link-service'

async function handle({ request }: { request: Request }) {
  try {
    const bearer = request.headers.has('authorization')
    const key = bearer ? await resolveApiKey(request) : null
    const session = bearer ? null : await auth.api.getSession({ headers: request.headers })
    if (
      !key &&
      (!session ||
        accountRestriction(session.user) ||
        isGuest(session.user) ||
        request.headers.get('origin') !== new URL(process.env.APP_BASE_URL || request.url).origin)
    )
      return json({ error: 'Access denied' }, 403)
    const data = (await readJsonLimited(request, 1500000)) as Record<string, string>
    if (!data || typeof data.action !== 'string') throw Error('Missing action')
    for (const [field, value] of Object.entries(data)) {
      if (field === 'context') {
        if (
          !value ||
          typeof value !== 'object' ||
          Array.isArray(value) ||
          Object.values(value).some((v) => typeof v !== 'string')
        )
          throw Error('Invalid simulation context')
      } else if (field === 'edits') {
        if (!Array.isArray(value)) throw Error('Invalid edits')
      } else if (field === 'passwordVerified') {
        if (typeof value !== 'boolean') throw Error('Invalid password assumption')
      } else if (field === 'threshold' && Number.isInteger(value)) {
        data.threshold = String(value)
      } else if (typeof value !== 'string') throw Error('Invalid input type')
    }
    if (
      key &&
      (!['simulate', 'plan', 'apply', 'rollback', 'history', 'managed'].includes(data.action) ||
        !key.scopes.includes('links:read') ||
        (!['history', 'simulate', 'managed'].includes(data.action) && !key.scopes.includes('links:write')))
    )
      return json({ error: 'Scope denied' }, 403)
    const actor = key
      ? { id: key.userId, role: key.role, organizationId: key.organizationId }
      : { ...session!.user, organizationId: data.org || null }
    return json(await command(actor, { ...data, credential: key?.id ?? '' }))
  } catch (err) {
    if (err instanceof LinkError) return json({ error: err.message }, err.status)
    const cause = (err as { cause?: { code: string; message: string } }).cause
    if (cause)
      return json(
        {
          error:
            cause.code === 'P0001'
              ? cause.message
              : cause.code === '23505'
                ? 'Already exists or code unavailable'
                : 'Conflict or access changed',
        },
        409,
      )
    return json(
      { error: err instanceof Error && !err.message.includes('\n') ? err.message : 'Check input fields' },
      400,
    )
  }
}
export const Route = createFileRoute('/api/operations')({ server: { handlers: { POST: handle } } })
