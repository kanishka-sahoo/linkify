import { shortcuts } from './features'
import { studioAllowed, studioAction, studioCounts } from './studio.server'
import { snapshot } from './changes.server'
import { getTableColumns, and, eq, sql, desc, inArray, type SQL } from 'drizzle-orm'
import { nanoid } from 'nanoid'
import { db } from './db'
import { auditEvent } from './audit'
import { hitLimit } from './ratelimit'
import { sha256 } from './keys'
import {
  workspacePreferences,
  changeSets,
  customRoles,
  linkGrants,
  links,
  revisions,
  placements,
  monitors,
  events,
  invitations,
  teams,
  teamMembers,
  memberships,
  organizations,
  user,
  auditLogs,
} from './schema'
import { scopedLinks, type Actor } from './link-access'
import { parseLinkInput, validateUrl } from './link-domain'
import { createLinkAs, updateLinkAs, deleteLinkAs, LinkError } from './link-service'
import { portableConfig, exportFormats } from './reliability'
import { runChecks } from './monitor.server'
import { getClickStats } from './stats'

export type Identity = Actor & { twoFactorEnabled?: boolean | null }
type Input = Record<string, string>
export function ensure(ok: unknown, message = 'Permission denied'): asserts ok {
  if (!ok) throw new LinkError(message, 403)
}
function required(value: string, max = 120) {
  ensure(value?.trim() && value.length <= max, 'Check the required fields')
  return value.trim()
}
async function rows<T extends Record<string, unknown>>(statement: SQL) {
  return (await db.execute<T>(statement)).rows
}
type Membership = {
  id: string
  name: string
  role: string
  studio: boolean
  hierarchy: boolean
  multiple: boolean
  identity: boolean
  directory: boolean
  integrations: boolean
  analytics: boolean
}
async function canCreate() {
  return (
    process.env.LINKIFY_ORGANIZATIONS !== 'off' &&
    (await rows(sql`select creation from instance_options where id=1`))[0]?.creation !== false
  )
}
async function workspaces(uid: string) {
  return rows<Membership>(sql`select o.*,m.role from organizations o join active_members m on o.id=m.organization_id
    where m.user_id=${uid} order by o.name`)
}
function admin(m?: Membership) {
  return m?.role === 'owner' || m?.role === 'admin'
}
const personalRights = ['open', 'view', 'stats', 'edit', 'manage', 'export', 'delete']
async function rights(actor: Actor, id: string) {
  const [row] = await db
    .select({ link: links, permissions: sql<string[]>`link_rights(links,${actor.id})` })
    .from(links)
    .where(
      and(
        eq(links.id, id),
        actor.organizationId ? eq(links.organizationId, actor.organizationId) : scopedLinks(actor, 'view'),
      ),
    )
  ensure(row, 'Link unavailable')
  return { link: row.link, perms: actor.organizationId ? row.permissions : personalRights }
}

export async function workspaceData(actor: Identity, d: Input) {
  const uid = actor.id
  const org = d.org || null
  const all = await workspaces(uid)
  const current = all.find((w) => w.id === org)
  ensure(!org || current, 'Workspace unavailable')
  const manage = admin(current)
  const full = current && current.role !== 'guest'
  const context = { ...actor, organizationId: org }
  const memberPage = sql`m.organization_id=${org} and m.user_id>${d.memberAfter || ''}
  and (${!d.person} or u.name ilike ${'%' + (d.person || '') + '%'} or u.email=${d.person || ''})
  and (${!d.role} or m.role=${d.role || ''}) and (${!d.state} or (m.suspended_at is not null)=${d.state === 'suspended'})
  and (${!d.team} or exists(select from team_members t where t.organization_id=m.organization_id and t.team_id=${d.team || ''} and t.user_id=u.id))`
  const [members, groups, audit, list, inventory] = await Promise.all([
    full
      ? rows<{ id: string; name: string; role: string; suspended: boolean }>(sql`
      select u.id,u.name,m.role,m.suspended_at is not null suspended from memberships m join "user" u on u.id=m.user_id
      where ${memberPage} order by m.user_id limit 101`)
      : [],
    full ? db.select().from(teams).where(eq(teams.organizationId, org!)) : [],

    manage
      ? db
          .select({
            action: auditLogs.action,
            at: auditLogs.createdAt,
            actor: auditLogs.actorUserId,
            target: auditLogs.targetId,
          })
          .from(auditLogs)
          .where(eq(auditLogs.organizationId, org!))
          .orderBy(desc(auditLogs.createdAt))
          .limit(80)
      : [],
    rows<{
      id: string
      code: string
      title: string | null
      team: string | null
      audience: string
      listed: boolean
      permissions: string[]
      status: string
      backup: boolean
      health: string | null
    }>(sql`
      with mine as materialized (select role from active_members where user_id=${uid} and organization_id=${org}),
      my_teams as materialized (select team_id from team_members where user_id=${uid} and organization_id=${org}),
      shared as materialized (select g.link_id,g.permission from link_grants g where g.organization_id=${org}
      and (g.expires_at is null or g.expires_at>now()) and (g.user_id=${uid} or g.team_id in (select team_id from my_teams)))
      select l.id,l.code,l.title,l.team_id team,l.audience,l.listed,r.permissions,l.status,
        case when 'edit'=any(r.permissions) then l.using_backup else false end backup,
        case when 'edit'=any(r.permissions) then m.last_result end health
      from links l left join monitors m on m.link_id=l.id
      cross join lateral (select ${
        org
          ? sql`case
        when l.steward_id=${uid} or l.team_id in (select team_id from my_teams) or l.id in (select link_id from shared)
        then link_rights(l,${uid})
        when l.audience in ('members','public') and exists(select from mine where role<>'guest') then array['open']
        else array[]::text[] end`
          : sql`array['open','view','stats','edit','manage','export','delete']`
      } permissions offset 0) r
      where ${
        org
          ? sql`l.organization_id=${org} and (l.steward_id=${uid} or l.team_id in (select team_id from my_teams)
              or l.id in (select link_id from shared) or (l.listed and ${!!current?.directory} and ${!!full} and l.audience in ('members','public')))
          and (r.permissions && array['view','stats','log'] or
        ('open'=any(r.permissions) and ((l.listed and ${!!current?.directory} and ${!!full}) or l.team_id in (select team_id from my_teams) or l.id in (select link_id from shared where permission='open' or permission like 'role:%'))))`
          : sql`l.user_id=${uid}`
      }
      and l.code>${d.after || ''} and (${!d.q} or l.code ilike ${'%' + (d.q || '') + '%'} or l.title ilike ${'%' + (d.q || '') + '%'} or exists(select from teams t where t.id=l.team_id and t.organization_id=l.organization_id and t.name ilike ${'%' + (d.q || '') + '%'}))
      order by l.code limit 101`),
    manage
      ? rows<{ id: string; code: string; team: string | null; steward: string | null; requested: boolean }>(sql`
      select id,code,team_id team,steward_id steward,exists(select from link_events e where e.link_id=links.id and kind like '% · reassign' and delivered_at is null) requested from links where organization_id=${org} and code>${d.inventoryAfter || ''} order by code limit 101`)
      : [],
  ])
  const roster = full
    ? await db
        .select()
        .from(teamMembers)
        .where(
          and(
            eq(teamMembers.organizationId, org!),
            inArray(teamMembers.userId, [uid, ...members.slice(0, 100).map((m) => m.id)]),
          ),
        )
    : []
  const pending = manage
    ? await rows<{ id: string; name: string; expires: string }>(sql`
    select u.id,u.name,max(i.expires_at) expires from invitations i join "user" u on u.id=i.user_id
    where i.organization_id=${org} and i.expires_at>now() group by u.id`)
    : []
  const [preferences] = await db.select().from(workspacePreferences).where(eq(workspacePreferences.userId, uid))
  const chart =
    full && current.hierarchy && d.chart === 'on'
      ? await rows<{ id: string; name: string; parentId: string | null }>(
          sql`select m.user_id id,u.name,membership.manager_id "parentId" from active_members m join memberships membership using(organization_id,user_id) join "user" u on m.user_id=u.id where m.organization_id=${org} and m.role<>'guest' and u.email not like '%@service.invalid' order by u.name,u.id`,
        )
      : []
  const available = await studioAllowed()
  const enabled = !!(org ? full && current.studio : preferences?.studio)
  const defaults = shortcuts(
    preferences,
    groups.filter((t) => roster.some((r) => r.teamId === t.id && r.userId === uid)),
  )
  const base = {
    studio: {
      available,
      enabled,
      defaults,
      counts:
        enabled && (!org || current?.role === 'owner') && d.features === 'on' ? await studioCounts(uid, org) : null,
    },
    preferences,
    chart,
    providers:
      current?.role === 'owner' && org === process.env.SCIM_ORG_ID
        ? [
            process.env.OIDC_ISSUER &&
              process.env.OIDC_CLIENT_ID &&
              process.env.OIDC_CLIENT_SECRET &&
              process.env.OIDC_JWKS_URL &&
              'OIDC',
            process.env.SAML_ENTRY_POINT?.startsWith('https://') &&
              process.env.APP_BASE_URL?.startsWith('https://') &&
              process.env.SAML_CERT &&
              process.env.SAML_ISSUER &&
              'SAML',
            process.env.SCIM_TOKEN && 'SCIM',
          ].filter(Boolean)
        : [],
    roles: org && full ? await db.select().from(customRoles).where(eq(customRoles.organizationId, org)) : [],
    all,
    current,
    manage,
    pending,
    inventory: inventory.slice(0, 100),
    inventoryNext: inventory.length > 100 ? inventory[99].code : null,
    members: members.slice(0, 100),
    memberNext: members.length > 100 ? members[99].id : null,
    groups: groups.map((g) => (current?.hierarchy ? g : { ...g, parentId: null })),
    roster,
    audit,
    list: list.slice(0, 100),
    next: list.length > 100 ? list[99].code : null,
    uid,
    creation: await canCreate(),
  }
  if (!d.id) return { ...base, detail: null }
  const { link: l, perms } = await rights(context, d.id)
  ensure(perms.includes('view') || perms.includes('stats') || perms.includes('log') || perms.includes('open'))
  const manager = perms.includes('manage')
  const view = perms.includes('view')
  const [history, grants, places, monitor, incidents, stats, backupCount] = await Promise.all([
    perms.includes('edit')
      ? db.select().from(revisions).where(eq(revisions.linkId, l.id)).orderBy(desc(revisions.revision)).limit(100)
      : [],
    manager ? db.select().from(linkGrants).where(eq(linkGrants.linkId, l.id)) : [],
    perms.includes('edit') ? db.select().from(placements).where(eq(placements.linkId, l.id)) : [],
    manager
      ? db
          .select({
            backups: monitors.backups,
            lastCheck: monitors.lastCheck,
            nextCheck: monitors.nextCheck,
            lastResult: monitors.lastResult,
            failures: monitors.failures,
            archive: monitors.archive,
            expected: monitors.expected,
            autoReturn: monitors.autoReturn,
            webhook: sql<boolean>`webhook is not null`,
          })
          .from(monitors)
          .where(eq(monitors.linkId, l.id))
      : [],
    manager ? db.select().from(events).where(eq(events.linkId, l.id)).orderBy(desc(events.createdAt)).limit(40) : [],
    perms.includes('stats') ? getClickStats(l.id, 30) : null,
    perms.includes('stats')
      ? rows<{ total: number }>(sql`select count(*)::int total from clicks where link_id=${l.id} and via_backup`)
      : [],
  ])
  return {
    ...base,
    detail: {
      id: l.id,
      protected:
        !!org &&
        perms.includes('edit') &&
        (await rows(sql`select from links where id=${l.id} and protected_link(links)`)).length > 0,
      revision: l.revision,
      code: l.code,
      title: l.title,
      url: view ? l.url : null,
      perms,
      audience: l.audience,
      listed: l.listed,
      team: l.teamId,
      steward: manager ? l.stewardId : null,
      creator: manager ? l.creatorId : null,
      status: l.status,
      backup: manager ? l.backupUrl : null,
      usingBackup: l.usingBackup,
      history,
      grants,
      places,
      monitor: monitor[0],
      incidents,
      backupCount: backupCount[0]?.total,
      clicks: stats ? l.clickCount : null,
      stats: stats ? { human: stats.human, bots: stats.bots, unique: stats.uniqueVisitors } : null,
    },
  }
}

export async function workspaceCommand(actor: Identity, d: Input, headers: Headers) {
  const uid = actor.id
  const org = d.org || null
  const action = required(d.action, 40)
  const ctx = { ...actor, organizationId: org }
  const via = { via: 'dashboard' as const, keyId: uid, headers }
  const done = async (target: string, extra: Record<string, unknown> = {}, workspace = org) => {
    await auditEvent({
      organizationId: workspace,
      actorUserId: uid,
      action: 'workspace.' + action,
      targetId: target,
      targetType: 'workspace',
      headers,
      metadata: { role: d.role, permission: d.permission, recipient: d.recipient },
    })
    return { ok: true, ...extra }
  }
  if (action === 'preferences') {
    const values = {
      tools: d.operations === 'show' || d.tools === 'on',
      collections: d.collections === 'on',
      hideTools: d.operations === 'hide',
      studioPin: ['show', 'hide'].includes(d.studioPin) ? d.studioPin : 'team',
    }
    await db
      .insert(workspacePreferences)
      .values({ userId: uid, ...values })
      .onConflictDoUpdate({ target: workspacePreferences.userId, set: values })
    return { ok: true }
  }
  if (action === 'createOrg' || action === 'startTeam') {
    ensure(await canCreate(), 'New workspaces are disabled by the instance administrator')
    ensure(actor.twoFactorEnabled, 'Enable two-factor authentication in Settings before creating an organization')
    const id = nanoid()
    if (action === 'startTeam') {
      await db.execute(sql`select start_team(${id},${nanoid()},${uid},${required(d.name)})`)
      return done(id, { org: id }, id)
    }
    await db.execute(sql`with created as (insert into organizations(id,name) values(${id},${required(d.name)}) returning id)
      insert into memberships(organization_id,user_id,role) select id,${uid},'owner' from created`)
    return done(id, { org: id }, id)
  }
  if (action === 'accept') {
    ensure((await hitLimit('invite:' + uid, 15, 60000)).allowed, 'Try again later')
    const [accepted] = await rows<{ organization_id: string }>(sql`
      with accepted as (delete from invitations i where hash=${sha256(required(d.token))} and user_id=${uid} and expires_at>now()
        and exists(select 1 from active_members m where m.user_id=i.invited_by and m.organization_id=i.organization_id and m.role in ('owner','admin'))
        returning organization_id,user_id,role)
      insert into memberships(organization_id,user_id,role) select organization_id,user_id,role from accepted
      on conflict do nothing returning organization_id`)
    ensure(accepted, 'Invalid, used or expired invitation')
    return done(uid, { org: accepted.organization_id }, accepted.organization_id)
  }
  const current = (await workspaces(uid)).find((w) => w.id === org)
  ensure(!org || current)
  const isAdmin = admin(current)
  if (action === 'studioToggle') {
    ensure(!org || current?.role === 'owner')
    const studio = d.enable === 'on'
    ensure(!studio || (await studioAllowed()), 'QR Studio is disabled by the installation')
    ensure(studio || d.confirm === 'keep', 'Confirm that existing printed codes should keep working')
    if (org) await db.update(organizations).set({ studio }).where(eq(organizations.id, org))
    else
      await db
        .insert(workspacePreferences)
        .values({ userId: uid, studio })
        .onConflictDoUpdate({ target: workspacePreferences.userId, set: { studio } })
    return done(org ?? uid)
  }
  if (action.startsWith('studio')) {
    ensure(!org || current?.role !== 'guest')
    return studioAction(uid, org, d, headers)
  }
  if (action === 'export') {
    const selected = await db
      .select({ ...getTableColumns(links), protected: sql<boolean>`protected_link(links)` })
      .from(links)
      .where(and(scopedLinks(ctx, 'export'), scopedLinks(ctx, 'view'), org ? undefined : eq(links.userId, uid)))
    return done(org ?? uid, portableConfig(selected, exportFormats.find((f) => f === d.format) ?? 'caddy'))
  }
  if (org && current) {
    if (action === 'rename') {
      ensure(current.role === 'owner')
      await db
        .update(organizations)
        .set({ name: required(d.name) })
        .where(eq(organizations.id, org))
      return done(org, { org })
    }
    if (action === 'renameTeam') {
      ensure(isAdmin && current.multiple)
      const changed = await rows(
        sql`update teams set name=${required(d.name)} where organization_id=${org} and id=${required(d.team)} returning id`,
      )
      ensure(changed.length)
      return done(d.team)
    }
    if (action === 'structure') {
      ensure(isAdmin && current.hierarchy)
      const target = required(d.target),
        parent = d.parent || null
      ensure(!parent || parent !== target, 'Choose a different parent')
      ensure(['team', 'person'].includes(d.kind))
      const changed =
        d.kind === 'team'
          ? await rows(
              sql`update teams set parent_id=${parent} where organization_id=${org} and id=${target} returning id`,
            )
          : await rows(sql`update memberships set manager_id=${parent} where organization_id=${org} and user_id=${target}
          and user_id in (select user_id from active_members where organization_id=${org} and role<>'guest')
          and (${parent}::text is null or exists(select from active_members where organization_id=${org} and user_id=${parent} and role<>'guest')) returning user_id`)
      ensure(changed.length, 'Choose active members in this workspace')
      return done(target)
    }
    if (action === 'teamTools') {
      ensure(current.role !== 'guest')
      const changed =
        await rows(sql`update teams set tools=${d.tools === 'on'},studio_pin=${d.studioPin === 'on'} where organization_id=${org} and id=${required(d.team)}
        and (${isAdmin} or exists(select from team_members where team_id=teams.id and organization_id=teams.organization_id and user_id=${uid} and role='lead')) returning id`)
      ensure(changed.length)
      return done(d.team)
    }
    if (action === 'settings') {
      ensure(current.role === 'owner')
      const multiple = d.features === 'on' ? d.multiple === 'on' : current.multiple
      if (!multiple)
        ensure(
          !(await rows(sql`select from teams where organization_id=${org} offset 1 limit 1`)).length,
          'This workspace already has multiple teams',
        )
      const hierarchy = d.features === 'on' ? d.hierarchy === 'on' : current.hierarchy
      const identity = d.features === 'on' ? d.identity === 'on' : current.identity
      if (identity && !current.identity)
        ensure(
          org === process.env.SCIM_ORG_ID && d.integrations === 'on',
          'Configure an identity provider and enable integrations first',
        )
      await db
        .update(organizations)
        .set({
          multiple,
          hierarchy,
          identity,
          directory: d.directory === 'on',
          analytics: d.analytics === 'on',
          integrations: d.integrations === 'on',
        })
        .where(eq(organizations.id, org))
      return done(org)
    }
    if (action === 'cancelInvite') {
      ensure(isAdmin)
      await db
        .delete(invitations)
        .where(and(eq(invitations.organizationId, org), eq(invitations.userId, required(d.user))))
      return done(d.user)
    }
    if (action === 'invite') {
      ensure((await hitLimit('send-invite:' + uid, 60, 3600000)).allowed, 'Invitation limit reached')
      ensure(isAdmin && ['member', 'guest'].includes(d.role))
      const [person] = await db
        .select({ id: user.id, role: user.role, deactivatedAt: user.deactivatedAt })
        .from(user)
        .where(eq(user.email, required(d.email, 320).toLowerCase()))
      ensure(person && person.role !== 'guest' && !person.deactivatedAt, 'Invite an existing active account')
      ensure(
        !(await db
          .select()
          .from(memberships)
          .where(and(eq(memberships.organizationId, org), eq(memberships.userId, person.id)))
          .then((r) => r.length)),
        'This account already belongs to the organization',
      )
      await db.delete(invitations).where(and(eq(invitations.organizationId, org), eq(invitations.userId, person.id)))
      const token = nanoid(40)
      await db.insert(invitations).values({
        hash: sha256(token),
        userId: person.id,
        organizationId: org,
        invitedBy: uid,
        role: d.role,
        expiresAt: new Date(Date.now() + 7 * 86400000),
      })
      return done(person.id, { token })
    }
    if (action === 'team') {
      ensure(isAdmin && current.multiple, 'Enable multiple teams first')
      const id = nanoid()
      await db.insert(teams).values({ id, organizationId: org, name: required(d.name) })
      return done(id)
    }
    if (['member', 'teamMember', 'remove', 'suspend', 'resume', 'previewRemoval'].includes(action)) {
      const target = required(d.user)
      const match = and(eq(memberships.organizationId, org), eq(memberships.userId, target))
      const [m] = await db.select().from(memberships).where(match)
      ensure(m)
      if (action === 'teamMember') {
        const team = required(d.team)
        const [lead] = await db
          .select()
          .from(teamMembers)
          .where(and(eq(teamMembers.organizationId, org), eq(teamMembers.teamId, team), eq(teamMembers.userId, uid)))
        ensure((isAdmin || lead?.role === 'lead') && m.role !== 'guest')
        ensure(['viewer', 'editor', 'lead', 'remove'].includes(d.role))
        if (d.role === 'remove')
          await db
            .delete(teamMembers)
            .where(
              and(eq(teamMembers.organizationId, org), eq(teamMembers.teamId, team), eq(teamMembers.userId, target)),
            )
        else
          await db
            .insert(teamMembers)
            .values({ organizationId: org, teamId: team, userId: target, role: d.role })
            .onConflictDoUpdate({
              target: [teamMembers.organizationId, teamMembers.teamId, teamMembers.userId],
              set: { role: d.role },
            })
        return done(target)
      }
      ensure(isAdmin && (current.role === 'owner' || m.role !== 'owner'))
      if (action === 'member') {
        ensure(current.role === 'owner' && ['owner', 'admin', 'member'].includes(d.role) && m.role !== 'guest')
        if (d.role !== 'member') {
          const [u] = await db.select().from(user).where(eq(user.id, target))
          ensure(u.twoFactorEnabled && !u.deactivatedAt, 'This member must enable two-factor authentication first')
        }
        await db.update(memberships).set({ role: d.role }).where(match)
      } else if (action === 'previewRemoval') {
        const [counts] = await rows(sql`select
          (select count(*) from links where organization_id=${org} and steward_id=${target}) as links,
          (select count(*) from team_members where organization_id=${org} and user_id=${target}) as teams,
          (select count(*) from link_grants where organization_id=${org} and user_id=${target}) as grants,
          (select count(*) from api_keys where organization_id=${org} and user_id=${target}) as keys,
          (select count(*) from oauth_grants where organization_id=${org} and user_id=${target}) as apps`)
        return { counts }
      } else if (action === 'remove') {
        ensure(target !== uid, 'Transfer ownership before leaving')
        await db.execute(sql`with moved as (update links set steward_id=${uid},changed_by=${uid},change_reason='Offboarding'
          where organization_id=${org} and steward_id=${target})
          delete from memberships where organization_id=${org} and user_id=${target}`)
      } else {
        ensure(target !== uid)
        await db
          .update(memberships)
          .set({ suspendedAt: action === 'suspend' ? new Date() : null })
          .where(match)
      }
      return done(target)
    }
    if (action === 'create') {
      const created = await createLinkAs(ctx, { code: d.code, url: d.url, title: d.title, teamId: d.team }, via)
      return { id: created.id }
    }
    if (action === 'transfer' || action === 'previewTransfer') {
      ensure(current.role !== 'guest')
      const [source] = await db
        .select()
        .from(links)
        .where(and(eq(links.id, d.id), eq(links.userId, uid)))
      ensure(source)
      if (action === 'previewTransfer') {
        const counts = await rows(sql`select (select count(*) from guest_access where owner_id=${uid}) as guests,
          (select count(*) from placements where link_id=${source.id} and retired_at is null) as placements,
          exists(select from monitors where link_id=${source.id}) as monitored`)
        return { counts: { ...counts[0], clicks: source.clickCount, revision: source.revision } }
      }
      const [moved] = await rows(sql`with moved as (
        update links set organization_id=${org},user_id=null,creator_id=${uid},steward_id=${uid},
          changed_by=${uid},change_reason='Transfer',audience='members',privacy_enabled=true,updated_at=now()
        where id=${source.id} and user_id=${uid} and revision=${Number(d.revision)}
        and exists(select from active_members where organization_id=${org} and user_id=${uid} and role<>'guest')
        returning id
      ), redacted as (update clicks set ip=null,city=null,user_agent=null where link_id in (select id from moved))
      select id from moved`)
      ensure(moved, 'Link changed. Preview the transfer again')
      return done(source.id, { org })
    }
  }
  const id = required(d.id)
  const { link, perms } = await rights(ctx, id)
  const can = (permission: string) => perms.includes(permission)
  const match = and(
    eq(links.id, id),
    eq(links.revision, link.revision),
    org ? eq(links.organizationId, org) : scopedLinks(ctx, 'edit'),
  )
  async function change(values: Partial<typeof links.$inferInsert>) {
    const [updated] = await db
      .update(links)
      .set({
        ...values,
        changedBy: uid,
        changeReason: action === 'restore' ? 'Restored version ' + d.revision : action,
        updatedAt: new Date(),
      })
      .where(
        and(
          match,
          org && action !== 'assign'
            ? sql`${action === 'restore' ? 'edit' : 'manage'}=any(link_rights(links,${uid}))`
            : undefined,
        ),
      )
      .returning({ id: links.id })
    ensure(updated, 'This link has changed. Refresh and retry')
  }
  if (org && action === 'delete') {
    ensure(can('delete') && can('manage'))
    return deleteLinkAs(ctx, id, via)
  }
  if (action === 'edit') {
    ensure(can('edit'))
    await updateLinkAs(ctx, id, { url: d.url, title: d.title, status: d.status }, via)
    return { ok: true }
  }
  if (action === 'restore') {
    ensure(can('edit') && Number(d.base) === link.revision, 'Refresh before restoring this version')
    const [old] = await db
      .select()
      .from(revisions)
      .where(and(eq(revisions.linkId, id), eq(revisions.revision, Number(d.revision))))
    ensure(old)
    const v = parseLinkInput(old.config)
    await change({
      rules: (old.config as { rules?: unknown[] }).rules ?? [],
      url: v.url,
      title: v.title,
      code: v.code,
      tags: v.tags,
      status: v.status,
      startsAt: v.startsAt ? new Date(v.startsAt) : null,
      expiresAt: v.expiresAt ? new Date(v.expiresAt) : null,
      maxClicks: v.maxClicks,
      expiredRedirectUrl: v.expiredRedirectUrl,
    })
    return done(id)
  }
  if (org && action === 'assign') {
    ensure(isAdmin)
    if (d.team) await change({ teamId: d.team, stewardId: null })
    else {
      const eligible = await rows(
        sql`select 1 from active_members where organization_id=${org} and user_id=${required(d.user)} and role<>'guest'`,
      )
      ensure(eligible.length)
      await change({ teamId: null, stewardId: d.user })
    }
    return done(id)
  }
  if (org && action === 'audience') {
    ensure(can('manage') && ['members', 'private', 'public'].includes(d.audience))
    if (d.audience === 'public')
      ensure((isAdmin || can('publish')) && d.confirm === 'yes', 'Public publishing requires confirmation')
    ensure(!d.listed || current?.directory)
    if (
      d.audience === 'public' &&
      link.audience !== 'public' &&
      (
        await rows(
          sql`select from links where id=${id} and (protected_link(links) or exists(select from controls where organization_id=${org} and policy='public'))`,
        )
      ).length
    ) {
      const before = { ...snapshot(link), audience: link.audience, listed: link.listed }
      const proposal = nanoid()
      await db.insert(changeSets).values({
        id: proposal,
        actor: uid,
        organizationId: org,
        environment: 'production',
        reason: 'Publish /' + link.code + ' publicly',
        items: [
          {
            id,
            revision: link.revision,
            before,
            after: { ...before, audience: 'public', listed: d.listed === 'on' },
            retire: false,
          },
        ],
      })
      return done(id, { proposal })
    }
    await change({ audience: d.audience, listed: d.listed === 'on' })
    return done(id)
  }
  if (org && action === 'grant') {
    ensure(can('manage'))
    const expiresAt = d.expires ? new Date(d.expires) : null
    ensure(!expiresAt || expiresAt > new Date(), 'Choose a future expiry')
    const permission = required(d.permission)
    ensure(
      ['open', 'view', 'edit', 'manage'].includes(permission) ||
        (current?.role === 'owner' &&
          permission.startsWith('role:') &&
          (
            await db
              .select()
              .from(customRoles)
              .where(and(eq(customRoles.id, permission.slice(5)), eq(customRoles.organizationId, org)))
          ).length === 1) ||
        (current?.role === 'owner' && ['publish', 'stats', 'log', 'export', 'delete'].includes(permission)),
    )
    const target = required(d.recipient)
    ensure(
      target !== uid || current?.role === 'owner' || permission === 'open',
      'Only owners may grant themselves elevated access',
    )
    const team = target.startsWith('team:')
    if (permission === 'manage') ensure(!expiresAt, 'Time-limited grants cannot delegate access')
    if (['delete', 'log', 'publish', 'export'].includes(permission))
      ensure(!team, 'Assign sensitive permissions to named people')
    if (!team) {
      const [m] = await rows<{ role: string }>(
        sql`select role from active_members where organization_id=${org} and user_id=${target}`,
      )
      ensure(
        m && (m.role !== 'guest' || (expiresAt && ['open', 'view', 'stats'].includes(permission))),
        'Guests require an expiry and read-only access',
      )
    }
    await db.insert(linkGrants).values({
      id: nanoid(),
      linkId: id,
      organizationId: org,
      userId: team ? null : target,
      teamId: team ? target.slice(5) : null,
      permission,
      expiresAt,
      grantedBy: uid,
    })
    return done(id)
  }
  if (org && (action === 'revoke' || action === 'previewRevoke')) {
    ensure(can('manage'))
    const [grant] = await db
      .select()
      .from(linkGrants)
      .where(and(eq(linkGrants.id, d.grant), eq(linkGrants.linkId, id)))
    ensure(grant && (current?.role === 'owner' || ['open', 'view', 'edit', 'manage'].includes(grant.permission)))
    if (action === 'previewRevoke') {
      const affected = await rows<{ name: string; remaining: string[] }>(sql`
        select u.name,link_rights(l,u.id,${grant.id}) remaining from links l
        join memberships m on l.organization_id=m.organization_id join "user" u on m.user_id=u.id
        where l.id=${id} and (u.id=${grant.userId} or exists(
          select from team_members t where t.organization_id=l.organization_id and t.team_id=${grant.teamId} and t.user_id=u.id))`)
      return { affected }
    }
    await db.delete(linkGrants).where(and(eq(linkGrants.id, d.grant), eq(linkGrants.linkId, id)))
    return done(id)
  }
  ensure(can('manage'))
  if (action === 'placement') {
    const quantity = d.quantity ? Number(d.quantity) : null
    ensure(quantity === null || (Number.isInteger(quantity) && quantity > 0))
    await db
      .insert(placements)
      .values({ id: nanoid(), linkId: id, label: required(d.label), owner: required(d.owner), quantity })
  } else if (action === 'retire') {
    await db
      .update(placements)
      .set({ retiredAt: new Date() })
      .where(and(eq(placements.linkId, id), eq(placements.id, d.placement)))
  } else if (action === 'monitor') {
    ensure(!link.usingBackup, 'Switch to primary before editing monitoring')
    const backups = [...new Set([d.backup, d.second, d.third].filter(Boolean).map(validateUrl))]
    ensure(!backups.includes(link.url), 'Use a different destination for the backup')
    if (org && backups.length)
      ensure(
        !(await rows(sql`select from links where id=${id} and protected_link(links)`)).length,
        'Configure backup destinations before enabling protection',
      )
    const backupUrl = backups[0] ?? null
    const webhook = d.webhook ? validateUrl(d.webhook) : null
    ensure(!webhook || webhook.startsWith('https://'), 'Use HTTPS for the webhook')
    const secret = webhook ? nanoid(40) : null
    ensure(!org || !webhook || current?.integrations, 'Workspace integrations are disabled')
    const values = {
      backups,
      archive: d.archive === 'on',
      expected: d.expected ? required(d.expected, 200) : null,
      autoReturn: d.autoReturn === 'on',
      webhook,
      secret,
      nextCheck: new Date(),
      lastResult: null,
      failures: 0,
      successes: 0,
    }
    await change({ backupUrl })
    await db.execute(sql`update link_events set next_attempt=null where link_id=${id} and delivered_at is null`)
    await db
      .insert(monitors)
      .values({ linkId: id, ...values })
      .onConflictDoUpdate({ target: monitors.linkId, set: values })
    return done(id, { secret })
  } else if (action === 'disable') {
    ensure(!link.usingBackup, 'Switch to primary first')
    await db.execute(sql`update link_events set next_attempt=null where link_id=${id} and delivered_at is null`)
    await db.delete(monitors).where(eq(monitors.linkId, id))
    await change({ backupUrl: null })
  } else if (action === 'switch') {
    ensure(link.backupUrl)
    await change({ usingBackup: !link.usingBackup })
  } else if (action === 'check') {
    ensure((await hitLimit('probe:' + uid, 12, 60000)).allowed, 'Try again in a minute')
    await runChecks(id)
  } else throw new LinkError('Unknown action', 400)
  return done(id)
}
