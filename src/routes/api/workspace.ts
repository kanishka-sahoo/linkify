import { createFileRoute } from '@tanstack/react-router'
import { auth } from '~/lib/auth'
import { accountRestriction, isGuest } from '~/lib/account-policy'
import { readJsonLimited } from '~/lib/http'
import { json } from '~/lib/api-response'
import { LinkError } from '~/lib/link-service'
import { workspaceCommand, workspaceData } from '~/lib/workspace.server'

async function handle({ request }: { request: Request }) {
  const session = await auth.api.getSession({ headers: request.headers })
  if (!session || accountRestriction(session.user) || isGuest(session.user))
    return json({ error: 'Sign in with an active account' }, 403)
  try {
    if (request.method === 'GET')
      return json(await workspaceData(session.user, Object.fromEntries(new URL(request.url).searchParams)))
    const origin = new URL(process.env.APP_BASE_URL || request.url).origin
    if (
      request.headers.get('origin') !== origin ||
      !request.headers.get('content-type')?.startsWith('application/json')
    )
      return json({ error: 'Invalid origin or content type' }, 403)
    const data = await readJsonLimited(request, 16384)
    if (
      !data ||
      typeof data !== 'object' ||
      Array.isArray(data) ||
      Object.values(data).some((v) => typeof v !== 'string')
    )
      return json({ error: 'Invalid fields' }, 400)
    return json(await workspaceCommand(session.user, data as Record<string, string>, request.headers))
  } catch (e) {
    if (e instanceof LinkError) return json({ error: e.message }, e.status)
    const cause = (e as { cause?: { message?: string; code?: string } }).cause
    if (cause?.code === '23505') return json({ error: 'That code or name is taken' }, 409)
    if (cause?.message?.startsWith('Protected link')) return json({ error: cause.message }, 409)
    if (cause?.message === 'Invalid reporting relationship')
      return json({ error: 'This would create a reporting loop or the org chart is disabled.' }, 409)
    if (cause?.message === 'Enable multiple teams first') return json({ error: cause.message }, 409)
    if (cause?.code === 'P0001') return json({ error: 'Keep at least one active owner' }, 409)
    return json({ error: 'Check the supplied fields and try again' }, 400)
  }
}
export const Route = createFileRoute('/api/workspace')({ server: { handlers: { GET: handle, POST: handle } } })
