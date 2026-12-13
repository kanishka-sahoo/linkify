import { createFileRoute } from '@tanstack/react-router'
import { sql } from 'drizzle-orm'
import { nanoid } from 'nanoid'
import { rows, need, str } from '~/lib/platform.server'
import { readJsonLimited } from '~/lib/http'
import { visible, type Bio } from '~/lib/bio'
import { hitLimit } from '~/lib/ratelimit'
import { clientIp } from '~/lib/keys'
export const Route = createFileRoute('/api/page')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          need(
            request.headers.get('origin') === new URL(request.url).origin &&
              request.headers.get('content-type')?.startsWith('application/json'),
          )
          const d = (await readJsonLimited(request, 5000)) as Record<string, string>
          const [p] = await rows<{ id: string; live: Bio; analytics: boolean }>(
            sql`select b.id,b.live,coalesce(o.analytics,true) analytics from bio_pages b join "user" u on b.user_id=u.id left join organizations o on o.id=b.org where b.handle=${str(d.handle, 32)} and u.deactivated_at is null and u.role<>'guest' and (b.org is null or exists(select from active_members where organization_id=b.org and user_id=u.id and role in ('owner','admin')))`,
          )
          need(p?.live)
          const form = ['Contact', 'Newsletter'].includes(d.kind)
          need((await hitLimit('page:' + p.id + form + clientIp(request), form ? 10 : 120, 60000)).allowed)
          if (form) {
            need(d.consent === 'on' && p.live.links.some((b) => b.type === d.kind && visible(b)))
            const email = str(d.email, 255)
            need(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
            const detail = {
              email,
              message: d.kind === 'Contact' ? str(d.message, 1500) : '',
              type: d.kind,
              consent: true,
            }
            await rows(
              sql`insert into platform_events(id,asset,kind,detail) values(${nanoid()},${p.id},'submission',${JSON.stringify(detail)}::jsonb)`,
            )
          }
          if (p.live.measure && p.analytics && (form || /^(view|click-\d{1,2})$/.test(d.kind)))
            await rows(
              sql`insert into platform_events(id,asset,kind) values(${nanoid()},${p.id},${form ? 'signup' : d.kind})`,
            )
          return new Response(null, { status: 204 })
        } catch {
          return new Response(null, { status: 400 })
        }
      },
    },
  },
})
