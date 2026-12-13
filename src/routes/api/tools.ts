import { createFileRoute } from '@tanstack/react-router'
import { readJsonLimited } from '~/lib/http'
import { command, ingest } from '~/lib/tools.server'
import { json } from '~/lib/api-response'
import { hitLimit } from '~/lib/ratelimit'
import { clientIp } from '~/lib/keys'
export const Route = createFileRoute('/api/tools')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          if (!request.headers.get('content-type')?.startsWith('application/json')) return json({}, 415)
          const d = (await readJsonLimited(request, 32000)) as Record<string, string>
          if (d.action === 'ingest' && (await hitLimit('campaign:' + clientIp(request), 300, 60000)).allowed)
            return json(await ingest(d))
          if (request.headers.get('origin') !== new URL(process.env.APP_BASE_URL || request.url).origin)
            return json({}, 403)
          return json(await command(request, d))
        } catch (e) {
          const message = e instanceof Error ? e.message : ''
          return json(
            {
              error:
                (e as any)?.cause?.code === '23505'
                  ? 'Already in use'
                  : /^(Check |Choose |Use |Invalid |Access denied|DNS |Incompatible |Unexpected )/.test(message)
                    ? message
                    : 'Unavailable. Check your fields and permissions.',
            },
            400,
          )
        }
      },
    },
  },
})
