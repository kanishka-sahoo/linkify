import { createHmac } from 'node:crypto'
import { send } from './monitor.server'
import { packages, availableDesign } from './packages.server'
import { emailEnabled } from './reports.server'
import { auditEvent } from './audit'
import { sql } from 'drizzle-orm'
import { nanoid } from 'nanoid'
import { domain, need, rows, scope, str, verifyDomain, collection, liveOwner } from './platform.server'
import { manifest } from './toolkit'
import { validateUrl } from './link-domain'
import { hitLimit } from './ratelimit'
import { sha256 } from './keys'
type Fields = Record<string, string>
function num(v: unknown, min: number, max: number) {
  const n = Number(v)
  need(Number.isSafeInteger(n) && n >= min && n <= max, 'Invalid number')
  return n
}
export async function statistics(id: string, publicView = false) {
  const totals = await rows(
    sql`select kind,count(*)::int n,case when count(detail->>'revenue')=count(*) then sum((detail->>'revenue')::numeric)::float end revenue from platform_events where asset=${id} and kind in ('visit','view','conversion','impression','custom') group by kind`,
  )
  const counts = Object.fromEntries(totals.map((t) => [t.kind, t.n]))
  const revenue = totals.find((t) => t.kind === 'conversion')?.revenue
  if (publicView) return { counts }
  if (revenue != null) counts.revenue = revenue
  const groups = await rows(
    sql`select kind,detail->>'source' source,detail->>'device' device,detail->>'country' country,detail->>'variant' variant,detail->>'event' event,date(created) as "day",count(*)::int n,max(created) latest from platform_events where asset=${id} group by 1,2,3,4,5,6,7 order by latest desc limit 500`,
  )
  return { counts, groups }
}
export async function command(request: Request, d: Fields) {
  const { uid, org, access, admin, analytics } = await scope(d.org, request.headers)
  need((await hitLimit('tools:' + uid, 120, 60000)).allowed)
  const { action, kind } = d
  if (!['list', 'templates', 'impact', 'health', 'stats', 'dry'].includes(action))
    await auditEvent({
      actorUserId: uid,
      organizationId: org,
      action: 'tools.attempt.' + action,
      targetId: d.id,
      targetType: kind,
    })
  const owned = sql`a.org is not distinct from ${org} and (${admin} or a.kind not in ('site','theme','qr','digest','alias')) and (a.owner=${uid} or ${!!org && admin}) and (a.link is null or exists(select from links l where l.id=a.link and ${access('manage')}))`
  const plugins = process.env.LINKIFY_PLUGINS !== 'off'
  const endpoint = process.env.LINKIFY_ANALYTICS_ENDPOINT,
    key = process.env.LINKIFY_ANALYTICS_SECRET
  const connector =
    plugins &&
    admin &&
    endpoint?.startsWith('https://') &&
    key &&
    (!org || (await rows(sql`select from organizations where id=${org} and integrations`)).length)
      ? new URL(endpoint).hostname
      : null
  if (action === 'templates')
    return plugins
      ? await rows(
          sql`select name,config->'style' style from platform_assets a where kind='qr' and enabled and ${availableDesign()} and org is not distinct from ${org} and (org is not null or owner=${uid})`,
        )
      : []
  const email =
    admin &&
    emailEnabled() &&
    !!(
      await rows(
        sql`select from "user" where id=${uid} and email_verified and (${!org} or exists(select from organizations where id=${org} and integrations))`,
      )
    ).length
  if (action === 'list') {
    const links = await rows(
      sql`select id,code,title,url,((organization_id is null or audience='public') and not protected_link(l)) as public from links l where ${access('manage')} order by created_at desc limit 500`,
    )
    const teams = org ? await rows(sql`select id,name from teams where organization_id=${org}`) : []
    const assets = await rows(
      sql`select a.*,l.code,(l.id is null or (${access('stats')})) can_measure,(select json_agg(t) from (select kind,created,detail from platform_events where asset=a.id and kind in ('step','paused','retry') order by created desc limit 10)t) history from platform_assets a left join links l on l.id=a.link where ${owned} order by a.created desc limit 500`,
    )
    const aliases = org
      ? await rows(
          sql`select a.id,a.name,a.config->>'type' type,t.name team,(select max(created) from platform_events where asset=a.id and detail->>'user'=${uid}) recent from platform_assets a join links l on l.id=a.link left join teams t on t.id=a.config->>'team' and t.organization_id=a.org where a.org=${org} and a.kind='alias' and a.enabled and ${access('open')} and ${liveOwner} and (a.config->>'team'='' or exists(select from team_members m where m.team_id=t.id and m.organization_id=a.org and m.user_id=${uid})) order by recent desc nulls last,a.name limit 500`,
        )
      : []
    return {
      assets: assets.map((a) =>
        a.kind === 'campaign' && !a.can_measure
          ? { ...a, config: { ...a.config, token: undefined, report: undefined } }
          : a,
      ),
      links,
      teams,
      aliases,
      admin,
      analytics,
      plugins,
      connector,
      email,
      uid,
      community: plugins && admin ? packages() : [],
      sharing: process.env.LINKIFY_SHARING !== 'off',
    }
  }
  if (action === 'impact') {
    need(Array.isArray(d.ids) && d.ids.length <= 500)
    return rows(sql`select l.code,(select string_agg(label,', ') from (
 select 'QR · '||label as label from placements where link_id=l.id and retired_at is null
 union all select 'Page · '||handle from bio_pages where user_id=${uid} and org is not distinct from ${org} and (live->'links' @> jsonb_build_array(jsonb_build_object('ref',l.id)) or draft->'links' @> jsonb_build_array(jsonb_build_object('ref',l.id)))
 union all select kind||' · '||name from platform_assets a where a.owner=${uid} and a.org is not distinct from ${org} and (a.link=l.id or a.config->>'variant'=l.id or a.config->>'end'=l.id) and kind<>'dismiss'
 union all select 'Workflow · '||trigger from automations where actor=${uid} and link_id=l.id and fired is null
 ) x) refs from links l where ${access('edit')} and l.id in(select jsonb_array_elements_text(${JSON.stringify(d.ids)}::jsonb))`)
  }
  if (action === 'health') {
    const days = num(d.days, 1, 3650)
    return rows(sql`with visible as (select l.*,count(*) over(partition by url) copies,(${analytics} and ${access('stats')} and not privacy_enabled) stats from links l where ${access('edit')})
 select l.id,l.code,l.title,l.copies::int,coalesce(m.failures,0) failures,l.using_backup backup,
 case when stats then l.created_at<now()-${days}*interval '1 day' and not exists(select from clicks where link_id=l.id and timestamp>=now()-${days}*interval '1 day') and not exists(select from click_daily where link_id=l.id and day>=current_date-${days}::int) end unused,
 l.organization_id is not null and l.team_id is null and not exists(select from active_members where organization_id=l.organization_id and user_id=l.steward_id) unassigned,
 (select count(*)::int from placements where link_id=l.id and retired_at is null) prints,
 (select count(*)::int from bio_pages b where b.org is not distinct from ${org} and (b.user_id=${uid} or ${!!org && admin}) and (b.live->'links' @> jsonb_build_array(jsonb_build_object('ref',l.id)) or b.draft->'links' @> jsonb_build_array(jsonb_build_object('ref',l.id)))) pages,
 (select string_agg(a.kind||' · '||a.name||case when a.expires<now() then ' (ended)' else '' end,', ') from platform_assets a where (a.link=l.id or a.config->>'variant'=l.id) and ${owned} and kind<>'dismiss') uses
 from visible l left join monitors m on m.link_id=l.id order by failures desc,copies desc limit 500`)
  }
  if (action !== 'create' && action !== 'dry') {
    const [a] = await rows(sql`select * from platform_assets a where id=${str(d.id)} and ${owned}`)
    need(a)
    if (action === 'delete') await rows(sql`delete from platform_assets where id=${a.id}`)
    else if (action === 'replay' && a.kind === 'workflow') {
      need(a.owner === uid && !a.enabled)
      // Requeue only an interrupted run. Completed effects stay committed.
      need(a.config.retries > 0 || a.config.position > 0, 'Choose an interrupted workflow')
      await rows(
        sql`update platform_assets set enabled=true,due=greatest(due,now()),config=config-'retries' where id=${a.id} and not enabled`,
      )
    } else if (action === 'exportSite' && a.kind === 'site') {
      need(connector && endpoint && key && a.enabled && a.config.verified && d.host === connector)
      const body = JSON.stringify({ api: 1, id: nanoid(), site: a.id, counts: (await statistics(a.id, true)).counts })
      const response = await send(new URL(endpoint), {
        body,
        signature: createHmac('sha256', key).update(body).digest('hex'),
      })
      need(response.status >= 200 && response.status < 300, 'Check connector availability')
    } else if (action === 'stop' && a.kind === 'campaign' && a.config.variant) {
      await rows(sql`update platform_assets set config=config||'{"stopped":true}' where id=${a.id}`)
    } else if (action === 'stats' && ['campaign', 'site'].includes(a.kind)) {
      need(
        a.kind === 'site' ||
          (analytics && !!(await rows(sql`select from links l where l.id=${a.link} and ${access('stats')}`)).length),
      )
      return statistics(a.id)
    } else if (action === 'verify' && a.kind === 'site') {
      await verifyDomain(a.name, a.config.challenge)
      await rows(sql`update platform_assets set enabled=true,config=config||'{"verified":true}' where id=${a.id}`)
    } else if (action === 'publish' && a.kind === 'campaign') {
      need(analytics && (await rows(sql`select from links l where l.id=${a.link} and ${access('stats')}`)).length)
      await rows(
        sql`update platform_assets set config=config||${JSON.stringify({ report: nanoid(32), until: Date.now() + 7 * 86400000 })}::jsonb where id=${a.id}`,
      )
    } else if (action === 'revoke')
      await rows(sql`update platform_assets set config=config-'report'-'until' where id=${a.id}`)
    else if (action === 'rollback' && ['qr', 'theme'].includes(a.kind) && a.config.previous)
      await rows(sql`update platform_assets set config=config->'previous' where id=${a.id}`)
    else if (action === 'toggle') {
      need(a.kind !== 'site' || a.config.verified)
      need(a.kind !== 'workflow' || a.owner === uid)
      await rows(
        sql`update platform_assets set enabled=not enabled, due=case when kind='workflow' and not enabled then greatest(due,now()) else due end where id=${a.id}`,
      )
    } else throw Error('Unsupported action')
    return {}
  }
  let name = str(d.name),
    link: string | null = null,
    enabled = true,
    due: string | null = null,
    expires: string | null = null
  let config: Record<string, unknown> = {}
  if (['alias', 'workflow', 'campaign', 'dismiss'].includes(kind)) {
    link = str(d.link)
    need((await rows(sql`select from links l where l.id=${link} and ${access('manage')}`)).length)
  }
  if (kind === 'alias') {
    need(
      org &&
        admin &&
        /^[a-z][a-z0-9-]{1,39}$/.test(name) &&
        !['admin', 'api', 'login', 'go', 'dashboard', 'setup', 'search'].includes(name),
      'Use a unique lower-case shortcut',
    )
    need(!d.team || (await rows(sql`select from teams where organization_id=${org} and id=${d.team}`)).length)
    need(['none', 'slug', 'number'].includes(d.type))
    if (d.type !== 'none')
      need(
        (await rows(sql`select from links l where id=${link} and not protected_link(l) and l.rules='[]'::jsonb`))
          .length,
        'Use an unprotected link without routing rules',
      )
    config = { team: d.team || '', type: d.type }
  } else if (kind === 'campaign') {
    const variant = d.variant || '',
      end = d.end || ''
    for (const target of [link, variant, end].filter(Boolean)) {
      need(
        (
          await rows(
            sql`select from links l where l.id=${target} and ${access('manage')} and (organization_id is null or audience='public') and not protected_link(l) and (${!variant} or password_hash is null)`,
          )
        ).length,
        'Use public, unprotected links',
      )
    }
    need(!variant || variant !== link)
    due = d.start ? new Date(d.start).toISOString() : null
    expires = d.expires ? new Date(d.expires).toISOString() : null
    need(!expires || expires > (due || new Date().toISOString()))
    need(/^[A-Z]{3}$/.test(d.currency))
    const budget = d.budget ? Number(d.budget) : null
    need(budget === null || (Number.isFinite(budget) && budget >= 0))
    config = {
      variant,
      end,
      weight: num(d.weight, 1, 99),
      sample: num(d.sample, 1, 10000000),
      source: str(d.source, 60),
      goal: str(d.goal),
      timezone: str(d.timezone),
      budget,
      currency: d.currency,
      token: nanoid(32),
    }
  } else if (kind === 'site') {
    need(admin)
    name = domain(name)
    enabled = false
    config = { challenge: nanoid(32), retention: num(d.retention, 1, 365), exclude: str(d.exclude || '', 100, true) }
  } else if (kind === 'workflow') {
    const w = JSON.parse(str(d.definition, 12000))
    need(
      [1, 2].includes(Number(w.version)) &&
        ['clicks', 'failure', 'expiry', 'spike', 'departure', 'ended', 'inactive'].includes(w.trigger),
    )
    if (['clicks', 'spike', 'inactive'].includes(w.trigger))
      need(analytics && (await rows(sql`select from links l where l.id=${link} and ${access('stats')}`)).length)
    const steps = Number(w.version) === 1 ? [w] : w.steps
    need(Array.isArray(steps) && steps.length && steps.length <= 8)
    const condition = w.condition || 'any'
    need(['any', 'active', 'paused'].includes(condition))
    config = {
      version: 2,
      trigger: w.trigger,
      condition,
      threshold: num(w.threshold, 1, 1000000),
      repeat: num(w.repeat || 0, 0, 365),
      steps: steps.map((s) => {
        const effect = s.effect || 'notify',
          when = s.when || 'any'
        need(
          ['notify', 'webhook', 'propose', 'reassign'].includes(effect) && ['any', 'active', 'paused'].includes(when),
        )
        need(org || (effect !== 'reassign' && w.trigger !== 'departure'))
        return {
          effect,
          when,
          wait: num(s.wait || 0, 0, 43200),
          destination: effect === 'propose' ? validateUrl(s.destination) : null,
        }
      }),
    }
    for (const s of config.steps as Record<string, string>[]) {
      const [test] = await rows(
        sql`select flow_allowed(f,l) allowed,flow_ready(f,l) ready from links l cross join jsonb_populate_record(null::automations,${JSON.stringify({ ...config, ...s, actor: uid, created_at: new Date() })}::jsonb) f where l.id=${link}`,
      )
      need(test.allowed, 'Check management permissions and webhook setup')
      if (action === 'dry') config.ready = test.ready
    }
    if (action === 'dry')
      return {
        message: config.ready ? 'Ready to run. All steps authorized.' : 'Waiting for trigger. All steps authorized.',
      }
    enabled = false
    due = new Date().toISOString()
  } else if (kind === 'theme' || kind === 'qr') {
    need(admin && plugins && d.allow === 'on')
    const pkg = manifest(JSON.parse(str(d.definition, 16000)))
    need(pkg.kind === kind && pkg.name === name)
    const source =
      d.signature &&
      packages().find((p) => p.signature === d.signature && JSON.stringify(p.design) === JSON.stringify(pkg))
    need(!d.signature || source, 'Invalid package signature')
    config = source ? { ...pkg, publisher: source.publisher, signature: source.signature } : pkg
    const [old] = await rows(sql`select * from platform_assets a where kind=${kind} and name=${name} and ${owned}`)
    if (old) {
      need(pkg.version > old.config.version, 'Choose a newer version')
      await rows(
        sql`update platform_assets set config=${JSON.stringify({ ...config, previous: { ...old.config, previous: undefined } })}::jsonb where id=${old.id} and config->>'version'=${String(old.config.version)}`,
      )
      return {}
    }
  } else if (kind === 'digest') {
    need(email && ['site', 'health'].includes(name))
    due = new Date(Date.now() + 7 * 86400000).toISOString()
    config = { period: nanoid() }
  } else need(kind === 'dismiss')
  const id = nanoid()
  await rows(
    sql`insert into platform_assets(id,kind,name,org,owner,link,config,enabled,due,expires) values(${id},${kind},${name},${org},${uid},${link},${JSON.stringify(config)}::jsonb,${enabled},${due},${expires})`,
  )
  return { id }
}
export async function ingest(d: Fields) {
  const [a] = await rows(
    sql`select * from platform_assets a where a.id=${str(d.id)} and kind='campaign' and enabled and config->>'token'=${str(d.token)} and exists(select from links l where l.id=a.link and l.organization_id is not distinct from a.org and not l.privacy_enabled and (l.user_id=a.owner or 'stats'=any(link_rights(l,a.owner)))) and ${collection} and ${liveOwner} and (due is null or due<=now()) and (expires is null or expires>now())`,
  )
  need(a && d.consent === 'yes' && ['impression', 'conversion'].includes(d.kind))
  const revenue = d.revenue !== '' && d.revenue != null ? Number(d.revenue) : null
  need(revenue === null || (Number.isFinite(revenue) && revenue >= 0 && revenue < 1e10))
  if (d.attributedAt) {
    const time = Date.parse(d.attributedAt)
    need(
      time <= Date.now() && time >= Date.now() - 7 * 86400000 && time >= Date.parse(a.due || a.created),
      'Invalid attribution window',
    )
  }
  const detail = {
    source: ['bio', 'qr'].includes(d.source) ? d.source : a.config.source,
    variant: a.config.variant && d.variant === 'B' ? 'B' : 'A',
    revenue: d.kind === 'conversion' ? revenue : null,
  }
  return {
    accepted: !!(
      await rows(
        sql`insert into platform_events(id,asset,kind,detail) values(${sha256(a.id + d.kind + str(d.eventId))},${a.id},${d.kind},${JSON.stringify(detail)}::jsonb) on conflict do nothing returning id`,
      )
    ).length,
  }
}
