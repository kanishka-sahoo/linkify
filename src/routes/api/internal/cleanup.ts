import { cleanShares } from '~/lib/shares.server'
import { sql } from 'drizzle-orm'
import { authorized } from '~/lib/cron.server'
import { createFileRoute } from '@tanstack/react-router'
import { and, eq, lt, notExists } from 'drizzle-orm'
import { db } from '~/lib/db'
import {
  apiKeys,
  auditLogs,
  authRateLimit,
  clicks,
  invitations,
  oauthClients,
  oauthCodes,
  oauthGrants,
  rateLimits,
} from '~/lib/schema'
import { rollupClicks } from '~/lib/stats'

function retentionDays(name: string, fallback: number, max: number) {
  const parsed = Number(process.env[name] ?? fallback)
  return Number.isInteger(parsed) && parsed > 0 && parsed <= max ? parsed : fallback
}

export const Route = createFileRoute('/api/internal/cleanup')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        if (!authorized(request)) return new Response('Unauthorized', { status: 401 })
        await cleanShares()
        await db.execute(
          sql`delete from platform_events e using platform_assets a where e.asset=a.id and a.kind in ('site','campaign','alias','workflow') and e.created<now()-coalesce((a.config->>'retention')::int,90)*interval '1 day'`,
        )
        const now = new Date()
        const analyticsCutoff = new Date(
          now.getTime() - retentionDays('ANALYTICS_RETENTION_DAYS', 90, 3650) * 86_400_000,
        )
        const auditCutoff = new Date(now.getTime() - retentionDays('AUDIT_RETENTION_DAYS', 365, 3650) * 86_400_000)
        const authLimitCutoff = Date.now() - 2 * 86_400_000

        // Roll up first: retention is about to delete the oldest raw clicks.
        const rolledUp = await rollupClicks(now)
        const [oldClicks, oldAudits, oldLimits, oldAuthLimits, expiredKeys] = await Promise.all([
          db.delete(clicks).where(lt(clicks.timestamp, analyticsCutoff)).returning({ id: clicks.id }),
          db.delete(auditLogs).where(lt(auditLogs.createdAt, auditCutoff)).returning({ id: auditLogs.id }),
          db.delete(rateLimits).where(lt(rateLimits.resetAt, now)).returning({ key: rateLimits.key }),
          db
            .delete(authRateLimit)
            .where(lt(authRateLimit.lastRequest, authLimitCutoff))
            .returning({ id: authRateLimit.id }),
          db.delete(apiKeys).where(lt(apiKeys.expiresAt, now)).returning({ id: apiKeys.id }),
        ])
        await Promise.all([
          db.execute(sql`delete from saml_requests where created_at<now()-interval '1 day'`),
          db.execute(
            sql`delete from clicks c using links l,controls p where c.link_id=l.id and l.organization_id=p.organization_id and c.timestamp<now()-coalesce((p.windows->>'analytics')::int,p.retention)*interval '1 day'`,
          ),
          db.execute(
            sql`delete from audit_logs a using controls p where a.organization_id=p.organization_id and a.created_at<now()-coalesce((p.windows->>'audit')::int,p.retention)*interval '1 day'`,
          ),
          db.execute(
            sql`delete from sources s using controls p where s.organization_id=p.organization_id and s.checked<now()-coalesce((p.windows->>'sources')::int,p.retention)*interval '1 day'`,
          ),
          db.execute(
            sql`delete from link_revisions r using links l,controls p where r.link_id=l.id and r.revision<l.revision and l.organization_id=p.organization_id and r.created_at<now()-coalesce((p.windows->>'revisions')::int,p.retention)*interval '1 day'`,
          ),
          db.execute(
            sql`delete from link_events e using links l,controls p where e.link_id=l.id and l.organization_id=p.organization_id and e.created_at<now()-coalesce((p.windows->>'incidents')::int,p.retention)*interval '1 day' and (e.next_attempt is null or e.delivered_at is not null)`,
          ),
          db.execute(
            sql`delete from automations a using links l,controls p where a.link_id=l.id and l.organization_id=p.organization_id and a.fired<now()-coalesce((p.windows->>'workflows')::int,p.retention)*interval '1 day'`,
          ),
          db.execute(
            sql`delete from change_sets c using controls p where c.organization_id=p.organization_id and coalesce(c.reverted_at,c.cancelled_at,c.applied_at)<now()-coalesce((p.windows->>'changes')::int,p.retention)*interval '1 day'`,
          ),
        ])
        const [, lapsedGrants] = await Promise.all([
          db.delete(oauthCodes).where(lt(oauthCodes.expiresAt, now)),
          db.delete(oauthGrants).where(lt(oauthGrants.refreshExpiresAt, now)).returning({ id: oauthGrants.id }),
          db.delete(invitations).where(lt(invitations.expiresAt, now)),
        ])
        // Registration is open, so forget clients nobody connected within a day.
        const unusedClients = await db
          .delete(oauthClients)
          .where(
            and(
              lt(oauthClients.createdAt, new Date(now.getTime() - 86_400_000)),
              notExists(db.select().from(oauthGrants).where(eq(oauthGrants.clientId, oauthClients.id))),
              notExists(db.select().from(oauthCodes).where(eq(oauthCodes.clientId, oauthClients.id))),
            ),
          )
          .returning({ id: oauthClients.id })

        return Response.json(
          {
            rolledUp,
            deleted: {
              clicks: oldClicks.length,
              auditLogs: oldAudits.length,
              rateLimits: oldLimits.length,
              authRateLimits: oldAuthLimits.length,
              apiKeys: expiredKeys.length,
              oauthGrants: lapsedGrants.length,
              oauthClients: unusedClients.length,
            },
          },
          { headers: { 'cache-control': 'no-store' } },
        )
      },
    },
  },
})
