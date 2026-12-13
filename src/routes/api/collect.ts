import { createFileRoute } from '@tanstack/react-router'
import { isbot } from 'isbot'
import { sql } from 'drizzle-orm'
import { need, rows, str, liveOwner } from '~/lib/platform.server'
import { readJsonLimited } from '~/lib/http'
import { clientIp, sha256 } from '~/lib/keys'
import { hitLimit } from '~/lib/ratelimit'
export const Route = createFileRoute('/api/collect')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          const ua = request.headers.get('user-agent') || ''
          need(!isbot(ua) && request.headers.get('sec-gpc') !== '1' && request.headers.get('dnt') !== '1')
          const d = (await readJsonLimited(request, 1500)) as Record<string, string>
          need(
            d.consent === 'yes' &&
              ['view', 'conversion', 'custom'].includes(d.kind) &&
              /^[\w-]{1,48}$/.test(str(d.event, 48)),
          )
          need((await hitLimit('collect:' + clientIp(request), 240, 60000)).allowed)
          const [a] = await rows(
            sql`select * from platform_assets a where id=${str(d.id)} and a.kind='site' and enabled and config->>'verified'='true' and ${liveOwner}`,
          )
          need(
            a &&
              request.headers.get('origin') === 'https://' + a.name &&
              !a.config.exclude
                .split(',')
                .map((x: string) => x.trim())
                .includes(d.event),
          )
          need((await hitLimit('site:' + a.id, 3000, 60000)).allowed)
          const country = request.headers.get('x-vercel-ip-country') || ''
          const detail = {
            event: d.event,
            country: /^[A-Z]{2}$/.test(country) ? country : 'Unknown',
            device: /mobile|android|iphone/i.test(ua) ? 'Mobile' : 'Desktop',
            source: typeof d.source === 'string' && /^[a-z0-9.-]{1,120}$/.test(d.source) ? d.source : 'Direct',
          }
          await rows(
            sql`insert into platform_events(id,asset,kind,detail) values(${sha256(a.id + str(d.eventId))},${a.id},${d.kind},${JSON.stringify(detail)}::jsonb) on conflict do nothing`,
          )
        } catch {
          /* Collection never blocks the embedding site. */
        }
        return new Response(null, {
          status: 204,
          headers: { 'cache-control': 'no-store', 'access-control-allow-origin': '*' },
        })
      },
    },
  },
})
