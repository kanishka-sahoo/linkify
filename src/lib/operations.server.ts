import { control } from './controls.server'
import type { Context } from './routing'
import { db } from './db'
import { sql, and, eq } from 'drizzle-orm'
import { nanoid } from 'nanoid'
import { customRoles, links } from './schema'
import { type Actor, scopedLinks } from './link-access'
import { plan, apply, recentPlans, own, inspectPlan } from './changes.server'
import { ensure } from './workspace.server'
import { generateApiKey } from './keys'
import { auditEvent } from './audit'
import { jobCommand } from './jobs.server'
import { scan, impact } from './discovery.server'

export async function command(
  actor: Actor,
  d: Record<string, string> & { context?: Context; edits?: Parameters<typeof plan>[1]['edits'] },
) {
  const { id: uid, organizationId: org = null } = actor
  const { action, id = '' } = d
  const member = org
    ? (
        await db.execute(
          sql`select m.role,o.integrations from active_members m join organizations o on o.id=m.organization_id where m.organization_id=${org} and m.user_id=${uid}`,
        )
      ).rows[0]
    : null
  ensure(!org || (member && member.role !== 'guest'))
  const admin = member?.role === 'owner' || member?.role === 'admin'
  async function done(result: unknown = { ok: true }) {
    await auditEvent({
      actorUserId: uid,
      organizationId: org,
      targetId: id || null,
      action: 'operations.' + action,
      targetType: 'workspace',
    })
    return result
  }
  if (action === 'simulate' || action === 'plan') return plan(actor, { ...d, simulate: action === 'simulate' })
  if (action === 'apply' || action === 'rollback') return apply(actor, id, action === 'rollback')
  if (action === 'draft') return inspectPlan(actor, id, d.context, d.at)
  if (action === 'history') return recentPlans(actor)
  if (action === 'overview') {
    const plans = await recentPlans(actor)
    const sources = (
      await db.execute(
        sql`select id,root,checked,coverage from sources where actor=${uid} and organization_id is not distinct from ${org} order by checked desc limit 50`,
      )
    ).rows
    const jobs = admin
      ? (
          await db.execute(
            sql`select id,state,cursor,jsonb_array_length(rows) total from operations where organization_id=${org} and actor=${uid} order by created_at desc limit 30`,
          )
        ).rows
      : []
    const requests = org
      ? (
          await db.execute(
            sql`select r.id,l.code,u.name,r.reason from access_requests r join links l on l.id=r.link_id join "user" u on u.id=r.user_id where r.organization_id=${org} and r.state='pending' and 'manage'=any(link_rights(l,${uid})) limit 100`,
          )
        ).rows
      : []
    const reviews = org
      ? (
          await db.execute(
            sql`select g.id,l.code,g.permission,g.reviewed_at,coalesce(u.name,t.name) recipient from link_grants g join links l on g.link_id=l.id left join "user" u on u.id=g.user_id left join teams t on t.id=g.team_id and t.organization_id=g.organization_id where g.organization_id=${org} and 'manage'=any(link_rights(l,${uid})) order by g.reviewed_at nulls first limit 100`,
          )
        ).rows
      : []
    const flows = (
      await db.execute(
        sql`select a.*,l.code,flow_allowed(a,l) enabled,e.kind,e.delivered_at from automations a join links l on l.id=a.link_id left join link_events e on e.id=a.id where l.organization_id is not distinct from ${org} and (l.user_id=${uid} or 'manage'=any(link_rights(l,${uid}))) order by a.fired desc limit 100`,
      )
    ).rows
    const settings =
      member?.role === 'owner'
        ? (await db.execute(sql`select * from controls where organization_id=${org}`)).rows[0]
        : null
    return { plans, sources, jobs, requests, reviews, flows, settings }
  }
  if (action === 'inspect') {
    const [link] = await db
      .select({ url: links.url, rules: links.rules, revision: links.revision })
      .from(links)
      .where(and(own(actor), scopedLinks(actor, 'edit'), eq(links.id, id)))
    ensure(link)
    const versions = (
      await db.execute(sql`select revision from link_revisions where link_id=${id} order by revision desc limit 100`)
    ).rows
    const [policy] = (
      await db.execute(
        sql`select protected_link(links) protected,exists(select from protections where link_id=links.id) explicit from links where id=${id}`,
      )
    ).rows
    return { ...link, versions, policy, impact: await impact(actor, [id]) }
  }
  if (action === 'scan') {
    ensure(!org || member?.integrations)
    return done(await scan(actor, d.root))
  }
  if (action === 'disconnect') {
    await db.execute(
      sql`delete from sources where id=${id} and actor=${uid} and organization_id is not distinct from ${org}`,
    )
    return done()
  }
  if (action === 'replay' && d.edits) {
    ensure(d.edits.length === 1 && d.edits[0].id === id)
    const historical = await control(actor, d, member?.role, d.context)
    ensure('previews' in historical && historical.previews)
    const proposed = await plan(actor, { edits: d.edits, simulate: true, at: d.at, context: d.context })
    return {
      ...historical,
      previews: [
        ...(historical.previews ?? []).map((p) => ({ ...p, label: 'Version ' + d.version })),
        ...proposed.previews.map((p) => ({ ...p, label: 'Draft' })),
      ],
    }
  }
  if (['dryRun', 'replay', 'managed'].includes(action)) return control(actor, d, member?.role, d.context)
  if (
    [
      'watch',
      'flowPause',
      'flowResume',
      'flowReplay',
      'policy',
      'domain',
      'verify',
      'sign',
      'withdraw',
      'reject',
      'reschedule',
      'protect',
      'unprotect',
    ].includes(action)
  )
    return done(await control(actor, d, member?.role, d.context))
  ensure(org)
  if (action === 'request') {
    ensure(d.reason?.trim() && d.reason.length <= 400)
    await db.execute(
      sql`insert into access_requests(id,organization_id,user_id,link_id,reason) select ${nanoid()},${org},${uid},id,${d.reason} from links where code=${d.code} and organization_id=${org} on conflict do nothing`,
    )
    return done({ message: 'Request submitted if eligible' })
  }
  if (action === 'approve' || action === 'deny') {
    const result =
      await db.execute(sql`with decision as (update access_requests r set state=${action} from links l where r.id=${id} and r.link_id=l.id and r.organization_id=${org} and r.state='pending' and 'manage'=any(link_rights(l,${uid})) returning r.*),
 granted as (insert into link_grants(id,organization_id,user_id,link_id,permission,granted_by,expires_at) select ${nanoid()},organization_id,user_id,link_id,'open',${uid},now()+interval '30 days' from decision where state='approve') select id from decision`)
    ensure(result.rows.length)
    return done()
  }
  if (action === 'review') {
    ensure(
      (
        await db.execute(
          sql`update link_grants g set reviewed_at=now() from links l where g.id=${id} and l.id=g.link_id and g.organization_id=${org} and 'manage'=any(link_rights(l,${uid})) returning g.id`,
        )
      ).rows.length,
    )
    return done()
  }
  ensure(admin)
  if (action === 'audit')
    return done(
      (
        await db.execute(
          sql`select id,created_at,action,actor_user_id,target_type,target_id from audit_logs where organization_id=${org} order by created_at desc`,
        )
      ).rows,
    )
  if (action === 'role') {
    ensure(member?.role === 'owner' && d.name?.trim() && d.name.length <= 60)
    const permissions = d.permissions.split(',').map((p) => p.trim())
    ensure(permissions.every((p) => ['edit', 'view', 'open', 'stats'].includes(p)))
    await db.insert(customRoles).values({ id: nanoid(), organizationId: org, name: d.name, permissions })
    return done()
  }
  if (action === 'service') {
    ensure(member?.role === 'owner' && member.integrations && d.name?.trim() && d.name.length <= 60)
    const sid = 'svc_' + nanoid()
    const key = generateApiKey()
    await db.execute(sql`with created as (insert into "user"(id,name,email) values(${sid},${'Service · ' + d.name},${sid + '@service.invalid'}) returning id),
 added as (insert into memberships(organization_id,user_id,role) select ${org},id,'member' from created returning user_id)
 insert into api_keys(id,user_id,organization_id,name,key_hash,key_prefix,expires_at,scopes) select ${nanoid()},user_id,${org},${d.name},${key.keyHash},${key.keyPrefix},now()+interval '90 days',${d.write === 'yes' ? sql`array['links:read','links:write']` : sql`array['links:read']`} from added`)
    return done({ key: key.key, expires: '90 days' })
  }
  const result = await jobCommand(uid, org, action, id, d.csv)
  return done(result)
}
