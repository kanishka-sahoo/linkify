import { sql } from 'drizzle-orm'
import { liveOwner, rows } from './platform.server'
import { sha256 } from './keys'
export const emailEnabled = () => !!(process.env.RESEND_API_KEY && process.env.LINKIFY_REPORT_FROM)
export async function deliverReports() {
  if (!emailEnabled()) return
  const pending = await rows(sql`with pending as (
 select id from platform_assets where kind='digest' and enabled and due<=now() order by due limit 5 for update skip locked)
 update platform_assets a set due=now()+interval '30 minutes' from pending where a.id=pending.id returning a.id`)
  await Promise.all(
    pending.map(async ({ id }) => {
      try {
        const [digest] = await rows(
          sql`select a.*,u.email from platform_assets a join "user" u on a.owner=u.id where a.id=${id} and a.enabled and u.email_verified and ${liveOwner} and (a.org is null or exists(select from active_members m join organizations o on o.id=m.organization_id where o.id=a.org and o.integrations and m.user_id=a.owner and m.role in ('owner','admin')))`,
        )
        if (!digest) {
          await rows(sql`update platform_assets set enabled=false where id=${id}`)
          return
        }
        const totals =
          digest.name === 'site'
            ? await rows(
                sql`select e.kind,count(*)::int total from platform_events e join platform_assets a on a.id=e.asset where a.kind='site' and a.enabled and a.owner=${digest.owner} and a.org is not distinct from ${digest.org} and e.created>now()-interval '7 days' group by 1`,
              )
            : await rows(
                sql`select count(*)::int total,count(*) filter(where m.failures>0)::int failing,count(*) filter(where l.using_backup)::int backup from links l left join monitors m on m.link_id=l.id where l.organization_id is not distinct from ${digest.org} and (l.user_id=${digest.owner} or 'edit'=any(link_rights(l,${digest.owner})))`,
              )
        const res = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          redirect: 'error',
          signal: AbortSignal.timeout(6000),
          headers: {
            Authorization: 'Bearer ' + process.env.RESEND_API_KEY,
            'content-type': 'application/json',
            'Idempotency-Key': sha256(id + String(digest.config.period)),
          },
          body: JSON.stringify({
            from: process.env.LINKIFY_REPORT_FROM,
            to: [digest.email],
            subject: digest.name === 'site' ? 'Linkify · Website events this week' : 'Linkify · Link health',
            text:
              totals
                .map((r) =>
                  Object.entries(r)
                    .map(([k, v]) => k + ' ' + v)
                    .join(' · '),
                )
                .join('\n') || 'No activity this week.',
          }),
        })
        if (!res.ok) throw Error('Delivery unavailable')
        await rows(
          sql`update platform_assets set due=now()+interval '7 days',config=jsonb_build_object('period',gen_random_uuid()::text) where id=${id}`,
        )
      } catch {
        await rows(
          sql`update platform_assets set enabled=coalesce((config->>'attempts')::int,0)<4,config=config||jsonb_build_object('attempts',coalesce((config->>'attempts')::int,0)+1) where id=${id}`,
        )
      }
    }),
  )
}
