import { createFileRoute } from '@tanstack/react-router'
import { timingSafeEqual } from 'node:crypto'
import { sql } from 'drizzle-orm'
import { nanoid } from 'nanoid'
import { db } from '~/lib/db'
import { sha256 } from '~/lib/keys'
import { auditEvent } from '~/lib/audit'
import { readJsonLimited } from '~/lib/http'

const urn = 'urn:ietf:params:scim:'
const respond = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { 'content-type': 'application/scim+json', 'cache-control': 'no-store' } })
const fail = (status: number, detail: string) =>
  respond({ schemas: [urn + 'api:messages:2.0:Error'], status: String(status), detail }, status)
type Payload = {
  externalId?: string
  userName?: string
  displayName?: string
  active?: boolean
  members?: { value: string }[]
  Operations?: { op: string; path: string; value: unknown }[]
}
async function handle({ request }: { request: Request }) {
  const { SCIM_ORG_ID: org, SCIM_TOKEN: token } = process.env
  if (
    !org ||
    !token ||
    token.length < 32 ||
    !timingSafeEqual(
      Buffer.from(sha256(request.headers.get('authorization') || '')),
      Buffer.from(sha256('Bearer ' + token)),
    )
  )
    return fail(401, 'Unauthorized')
  const url = new URL(request.url)
  const [, kind, ref] = url.pathname.match(/^\/api\/scim\/v2\/(Users|Groups)(?:\/([\w-]+))?\/?$/) ?? []
  if (!kind) return fail(404, 'Unknown resource')
  const person = kind === 'Users'
  const method = request.method
  const id = ref || nanoid()
  const schema = urn + 'schemas:core:2.0:' + (person ? 'User' : 'Group')
  const where = sql`s.organization_id=${org} and s.kind=${kind}`
  try {
    if (!(await db.execute(sql`select id from organizations where id=${org} and integrations and identity`)).rows.length)
      return fail(403, 'Integration disabled')
    const filter = url.searchParams.get('filter')
    const match = filter?.match(/^(userName|externalId|displayName) eq "([^"]+)"$/i)
    if (filter && !match) return fail(400, 'Unsupported filter')
    async function read(single: boolean) {
      const field = match?.[1].toLowerCase() === 'externalid' ? sql`s.external_id` : person ? sql`u.email` : sql`t.name`
      const start = Math.max(1, Number(url.searchParams.get('startIndex') || 1))
      const count = Math.min(200, Math.max(1, Number(url.searchParams.get('count') ?? 100)))
      const rows = (
        await db.execute(sql`select s.resource_id id,s.external_id "externalId",count(*) over() total,
 ${
   person
     ? sql`u.email "userName",u.name "displayName",m.suspended_at is null active from scim_identities s join "user" u on u.id=s.resource_id join memberships m on m.user_id=u.id and m.organization_id=s.organization_id`
     : sql`t.name "displayName",coalesce((select json_agg(json_build_object('value',user_id)) from team_members where team_id=t.id and organization_id=t.organization_id),'[]') members from scim_identities s join teams t on t.id=s.resource_id and t.organization_id=s.organization_id`
 }
 where ${where} ${single ? sql`and s.resource_id=${id}` : match ? sql`and ${field}=${match[2]}` : sql``} order by s.resource_id limit ${single ? 1 : Math.max(1, count)} offset ${single ? 0 : start - 1}`)
      ).rows
      const Resources = rows.map(({ total, ...r }) => ({ ...r, schemas: [schema] }))
      if (single)
        return Resources.length ? respond(Resources[0], method === 'POST' ? 201 : 200) : fail(404, 'Not found')
      return respond({
        schemas: [urn + 'api:messages:2.0:ListResponse'],
        totalResults: Number(rows[0]?.total ?? 0),
        startIndex: start,
        itemsPerPage: count ? rows.length : 0,
        Resources: count ? Resources : [],
      })
    }
    if (method === 'GET') return read(!!ref)
    if ((method === 'POST') === !!ref) return fail(400, 'Check resource path')
    const d = method === 'DELETE' ? {} : ((await readJsonLimited(request, 1000000)) as Payload)
    if (ref && !(await db.execute(sql`select from scim_identities s where ${where} and resource_id=${id}`)).rows.length)
      return fail(404, 'Unknown managed identity')
    const external = d.externalId?.trim() || id
    const name = d.displayName?.trim() || d.userName?.trim()
    if (method === 'DELETE') {
      await db.execute(sql`with removed as (delete from scim_identities s where ${where} and resource_id=${id} returning resource_id)
 ${person ? sql`delete from memberships where organization_id=${org} and user_id in(select resource_id from removed)` : sql`delete from teams where organization_id=${org} and id in(select resource_id from removed)`}`)
    } else if (person) {
      const email = d.userName?.trim().toLowerCase()
      if (!ref) {
        if (!email || !/^\S+@\S+\.\S+$/.test(email) || !name || email.endsWith('@service.invalid'))
          return fail(400, 'Provide userName as email')
        await db.execute(sql`with created as (insert into "user"(id,email,name) values(${id},${email},${name}) returning id),
 added as (insert into memberships(organization_id,user_id,role,suspended_at) select ${org},id,'member',case when ${d.active === false} then now() end from created returning user_id)
 insert into scim_identities(organization_id,kind,resource_id,external_id) select ${org},${kind},user_id,${external} from added`)
      } else {
        for (const op of d.Operations ?? []) {
          if (op.op.toLowerCase() !== 'replace') return fail(400, 'Use replace')
          if (op.path === 'active') d.active = op.value as boolean
          else if (op.path === 'displayName') d.displayName = String(op.value)
          else if (!op.path && typeof op.value === 'object' && op.value && 'active' in op.value)
            d.active = op.value.active as boolean
          else return fail(400, 'Unsupported patch')
        }
        if (d.active !== undefined && typeof d.active !== 'boolean') return fail(400, 'Invalid active flag')
        await db.execute(sql`with updated as (update memberships set suspended_at=case when ${d.active === false} then now() when ${d.active === true} then null else suspended_at end where organization_id=${org} and user_id=${id} and role in ('member','guest') returning user_id)
 update "user" set name=coalesce(${d.displayName || null},name) where id in(select user_id from updated)`)
      }
    } else {
      if (!ref && !name) return fail(400, 'Missing displayName')
      let members = d.members
      let mode = 'replace'
      if (method === 'PATCH') {
        const op = d.Operations?.[0]
        if (!op || d.Operations?.length !== 1) return fail(400, 'Use a single members operation')
        mode = op.op.toLowerCase()
        const remove = op.path?.match(/^members\[value eq "([\w-]+)"\]$/)
        if (!['add', 'remove', 'replace'].includes(mode) || (op.path !== 'members' && !(remove && mode === 'remove')))
          return fail(400, 'Unsupported patch')
        members = remove ? [{ value: remove[1] }] : (op.value as { value: string }[])
        if (!Array.isArray(members)) return fail(400, 'Expected members')
      }
      const ids = JSON.stringify((members ?? []).map((m) => m.value))
      const result =
        await db.execute(sql`with desired as (select distinct jsonb_array_elements_text(${ids}::jsonb) uid),
 valid as (select uid from desired join scim_identities s on s.resource_id=uid and s.kind='Users' and s.organization_id=${org} join memberships m on m.organization_id=s.organization_id and m.user_id=uid),
 ok as (select 1 where (select count(*) from valid)=(select count(*) from desired)),
 target as (${ref ? sql`update teams set name=coalesce(${name || null},name) where id=${id} and organization_id=${org} and exists(select from ok) returning id` : sql`insert into teams(organization_id,id,name) select ${org},${id},${name} from ok returning id`}),
 mapped as (insert into scim_identities(organization_id,kind,resource_id,external_id) select ${org},${kind},id,${external} from target where ${!ref}),
 removed as (delete from team_members where organization_id=${org} and team_id in(select id from target) and ${members !== undefined && mode !== 'add'} and (user_id in(select uid from valid))=${mode === 'remove'}),
 added as (insert into team_members(organization_id,team_id,user_id,role) select ${org},id,uid,'viewer' from target,valid where ${mode !== 'remove'} on conflict do nothing)
 select id from target`)
      if (!result.rows.length) return fail(400, 'Unknown group member')
    }
    await auditEvent({ organizationId: org, targetId: id, targetType: kind, action: 'scim.' + method.toLowerCase() })
    return method === 'DELETE' ? new Response(null, { status: 204 }) : read(true)
  } catch {
    return fail(409, 'Conflicting or invalid resource')
  }
}
export const Route = createFileRoute('/api/scim/v2/$')({
  server: { handlers: { GET: handle, POST: handle, PUT: handle, PATCH: handle, DELETE: handle } },
})
