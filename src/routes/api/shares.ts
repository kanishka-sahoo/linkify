import { createFileRoute } from '@tanstack/react-router'
import { readJsonLimited } from '~/lib/http'
import { shareCommand } from '~/lib/shares.server'
import { json } from '~/lib/api-response'
export const Route = createFileRoute('/api/shares')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        if (
          request.headers.get('origin') !== new URL(process.env.APP_BASE_URL || request.url).origin ||
          !request.headers.get('content-type')?.startsWith('application/json')
        )
          return json({ error: 'Invalid origin' }, 403)
        try {
          return json(await shareCommand(request, (await readJsonLimited(request, 3200000)) as Record<string, string>))
        } catch {
          return json({ error: 'Unavailable. Check your access, password, expiry or upload limits.' }, 403)
        }
      },
    },
  },
})
