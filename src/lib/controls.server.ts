import { sql, eq, and } from 'drizzle-orm'
import { resolveTxt } from 'node:dns/promises'
import { nanoid } from 'nanoid'
import { db } from './db'
import { links, automations } from './schema'
import { type Actor, scopedLinks } from './link-access'
import { own } from './changes.server'
import { validateUrl, evaluateRedirect } from './link-domain'
import { routeDecision, parseRules, type Context } from './routing'
import { LinkError } from './link-service'

function requireAccess(ok: unknown): asserts ok {
  if (!ok) throw new LinkError('Unavailable or permission changed', 403)
}
export async function control(actor: Actor, d: Record<string, string>, role: unknown, context: Context = {}) {
  const { id: uid, organizationId: org = null } = actor
  const { action, id } = d
  if (action === 'policy' || action === 'domain' || action === 'verify') {
    requireAccess(org && role === 'owner')
    if (action === 'policy') {
      const windows: Record<string, number> = {}
      for (const field of ['analytics', 'audit', 'sources', 'revisions', 'incidents', 'workflows', 'changes']) {
        if (!d[field]) continue
        const n = Number(d[field])
        if (!Number.isInteger(n) || n < 1 || n > 3650) throw Error('Use 1–3650 days or leave the override empty')
        windows[field] = n
      }
      const days = Number(d.retention)
      if (!['standard', 'public', 'all'].includes(d.policy) || !Number.isInteger(days) || days < 0 || days > 3650)
        throw Error('Choose a policy and retention of 0–3650 days')
      await db.execute(
        sql`with locked as (select id from organizations where id=${org} for update) insert into controls(organization_id,policy,retention,windows) select id,${d.policy},${days || null},${JSON.stringify(windows)}::jsonb from locked on conflict(organization_id) do update set policy=excluded.policy,retention=excluded.retention,windows=excluded.windows`,
      )
    } else if (action === 'domain') {
      const domain = d.domain.trim().toLowerCase()
      if (!/^(?:[a-z0-9][a-z0-9-]{0,62}\.)+[a-z]{2,63}$/.test(domain) || domain.length > 245)
        throw Error('Use a valid DNS domain')
      await db.execute(
        sql`insert into controls(organization_id,domain,challenge) values(${org},${domain},${nanoid(32)}) on conflict(organization_id) do update set domain=excluded.domain,challenge=excluded.challenge,verified_at=null`,
      )
    } else {
      const [c] = (
        await db.execute<{ domain: string; challenge: string }>(
          sql`select domain,challenge from controls where organization_id=${org}`,
        )
      ).rows
      requireAccess(c?.domain)
      const records = await resolveTxt('_linkify.' + c.domain).catch(() => [])
      if (!records.some((r) => r.join('') === 'linkify=' + c.challenge))
        throw Error('TXT record not found. Check the value and allow DNS to propagate.')
      requireAccess(
        (
          await db.execute(
            sql`update controls set verified_at=now() where organization_id=${org} and challenge=${c.challenge} returning organization_id`,
          )
        ).rows.length,
      )
    }
    return { ok: true }
  }
  if (action === 'protect' || action === 'unprotect') {
    requireAccess(org && role === 'owner')
    const change =
      action === 'protect'
        ? sql`insert into protections(link_id) select id from eligible on conflict do nothing`
        : sql`delete from protections where link_id in(select id from eligible)`
    const result = await db.execute(
      sql`with eligible as (select id from links where organization_id=${org} and id=${id} and 'manage'=any(link_rights(links,${uid})) for update), changed as (${change}) select id from eligible`,
    )
    requireAccess(result.rows.length)
    return { ok: true }
  }
  if (['sign', 'reject', 'withdraw', 'reschedule'].includes(action)) {
    const when = d.schedule ? new Date(d.schedule) : null
    if (when && !(when > new Date())) throw Error('Choose a future publication time')
    const update =
      action === 'sign'
        ? sql`reviewer=${uid},approved_at=now(),failure=null`
        : action === 'reschedule'
          ? sql`scheduled_at=${when},failure=null`
          : sql`cancelled_at=now()`
    const permitted = action === 'withdraw' || action === 'reschedule' ? sql`actor=${uid}` : sql`may_review(p,${uid})`
    const result = await db.execute(
      sql`update change_sets p set ${update} where id=${id} and organization_id is not distinct from ${org} and applied_at is null and cancelled_at is null and ${permitted} and (${action !== 'sign'} or encode(sha256(convert_to(jsonb_build_array(items,scheduled_at,reason)::text,'UTF8')),'hex')=${d.stamp || ''}) and not exists(select from jsonb_array_elements(items) i left join links l on l.id=i->>'id' where (i->>'revision')::int>0 and l.revision is distinct from (i->>'revision')::int and ${action === 'sign'}) returning id`,
    )
    if (!result.rows.length)
      throw new LinkError('Review unavailable or proposal changed. Reload and review the current draft.', 403)
    return { ok: true }
  }
  if (action === 'managed') {
    const [link] = await db
      .select({
        id: links.id,
        url: links.url,
        title: links.title,
        code: links.code,
        status: links.status,
        rules: links.rules,
        revision: links.revision,
        expiresAt: links.expiresAt,
      })
      .from(links)
      .where(and(own(actor), scopedLinks(actor, 'edit'), eq(links.managedKey, d.key)))
    if (!link) throw new LinkError('Managed resource unavailable', 404)
    return link
  }
  if (action === 'flowPause' || action === 'flowResume' || action === 'flowReplay') {
    const valid = sql`a.id=${id} and l.id=a.link_id and l.organization_id is not distinct from ${org} and (l.user_id=${uid} or 'manage'=any(link_rights(l,${uid})))`
    if (action === 'flowReplay') {
      requireAccess((await db.execute(sql`select from automations a,links l where ${valid}`)).rows.length)
      const [row] = (await db.execute(sql`select fire_flows(${id}) total`)).rows
      return {
        message: row.total
          ? 'Event delivered'
          : 'No effect. Already delivered, paused, ineligible or waiting for the trigger.',
      }
    }
    requireAccess(
      (
        await db.execute(
          sql`update automations a set paused=${action === 'flowPause'} from links l where ${valid} returning a.id`,
        )
      ).rows.length,
    )
    return { ok: true }
  }
  const [l] = await db
    .select()
    .from(links)
    .where(and(eq(links.id, id), own(actor), scopedLinks(actor, 'edit')))
  requireAccess(l)
  if (action === 'replay') {
    const [r] = (
      await db.execute<{ config: Record<string, unknown> }>(
        sql`select config from link_revisions where link_id=${id} and revision=${Number(d.version)}`,
      )
    ).rows
    requireAccess(r)
    const c = r.config
    const now = new Date(d.at || Date.now())
    if (!Number.isFinite(now.getTime())) throw Error('Invalid simulation time')
    const decision = evaluateRedirect(
      {
        ...l,
        url: String(c.url),
        status: String(c.status),
        startsAt: c.startsAt ? new Date(String(c.startsAt)) : null,
        expiresAt: c.expiresAt ? new Date(String(c.expiresAt)) : null,
        maxClicks: c.maxClicks as number | null,
        expiredRedirectUrl: c.expiredRedirectUrl as string | null,
      },
      { allowed: true, passwordVerified: false },
      now,
    )
    const result =
      decision.state === 'redirect'
        ? routeDecision(decision.url, parseRules(c.rules ?? []), { ...context, returning: undefined }, now)
        : decision
    return {
      previews: [{ code: c.code, ...result }],
      message:
        'Historical estimate · Current authorization, password and counters. Prior audience, backup health and visitor history are unknown.',
    }
  }
  const [rights] = (
    await db.execute(
      sql`select link_rights(links,${uid}) rights,exists(select from monitors where link_id=links.id and webhook is not null) webhook from links where id=${id}`,
    )
  ).rows
  const allowed = (r: string) => !org || (rights.rights as string[]).includes(r)
  requireAccess(allowed('manage'))
  const { trigger, effect = 'notify', condition = 'any' } = d
  const threshold = Number(d.threshold)
  if (
    !['clicks', 'spike', 'expiry', 'ended', 'departure', 'failure'].includes(trigger) ||
    !['notify', 'webhook', 'propose', 'reassign'].includes(effect) ||
    !['any', 'active', 'paused'].includes(condition) ||
    !Number.isInteger(threshold) ||
    threshold < 1 ||
    threshold > 1000000 ||
    (d.version && d.version !== '1')
  )
    throw Error('Invalid workflow definition')
  if (['clicks', 'spike'].includes(trigger) && !allowed('stats'))
    throw Error('Traffic triggers require analytics and statistics access')
  if (!org && (trigger === 'departure' || effect === 'reassign')) throw Error('Reassignment requires an organization')
  if (effect === 'webhook' && !rights.webhook) throw Error('Configure a signed webhook under Monitoring first')
  const destination = effect === 'propose' ? validateUrl(d.destination) : null
  if (destination === l.url) throw Error('Choose a different destination')
  if (action === 'dryRun') {
    const [row] = (
      await db.execute(
        sql`select flow_ready(jsonb_populate_record(null::automations,${JSON.stringify({ trigger, threshold, condition })}::jsonb),links) ready from links where id=${id}`,
      )
    ).rows
    return {
      message:
        (row.ready ? 'Would run now' : 'Waiting for trigger') +
        ' · Requires management' +
        (['clicks', 'spike'].includes(trigger) ? ' and statistics access' : '') +
        ' · ' +
        effect +
        ' · No effect committed',
    }
  }
  requireAccess(action === 'watch')
  await db
    .insert(automations)
    .values({ id: nanoid(), actor: uid, linkId: id, trigger, threshold, condition, effect, destination })
  return { message: 'Workflow enabled. The scheduled runner checks this event once per cycle.' }
}
