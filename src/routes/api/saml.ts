import { DOMParser } from '@xmldom/xmldom'
import { createFileRoute } from '@tanstack/react-router'
import { SAML, ValidateInResponseTo, type CacheProvider } from '@node-saml/node-saml'
import { createHmac, randomBytes } from 'node:crypto'
import { sql } from 'drizzle-orm'
import { db } from '~/lib/db'
import { auth } from '~/lib/auth'
import { readBodyLimited } from '~/lib/http'
import { auditEvent } from '~/lib/audit'
import { hitLimit } from '~/lib/ratelimit'
import { clientIp } from '~/lib/keys'

async function handle({ request }: { request: Request }) {
  const {
    SAML_ENTRY_POINT: entryPoint,
    SAML_CERT: cert,
    SAML_ISSUER: issuer,
    SCIM_ORG_ID: org,
    APP_BASE_URL: base,
  } = process.env
  if (!org || !entryPoint || !cert || !issuer || !base?.startsWith('https://') || !entryPoint.startsWith('https://'))
    return new Response('Unavailable', { status: 404 })
  if (!(await db.execute(sql`select from organizations where id=${org} and identity and integrations`)).rows.length)
    return new Response('Unavailable', { status: 404 })
  const start = request.method === 'GET'
  if (!(await hitLimit('saml:' + clientIp(request), 30, 60000)).allowed)
    return new Response('Try later', { status: 429 })
  const state = start
    ? randomBytes(32).toString('hex')
    : request.headers.get('cookie')?.match(/(?:^|; )__Host-linkify-saml=([a-f0-9]{64})(?:;|$)/)?.[1]
  if (!state) return new Response('Restart sign-in', { status: 403 })
  const get = async (k: string | null, remove: boolean) => {
    const key = state + ':' + k
    const q = remove
      ? sql`delete from saml_requests where id=${key} and created_at>now()-interval '5 minutes' returning value`
      : sql`select value from saml_requests where id=${key} and created_at>now()-interval '5 minutes'`
    return (await db.execute<{ value: string }>(q)).rows[0]?.value ?? null
  }
  const cacheProvider: CacheProvider = {
    async saveAsync(k, v) {
      await db.execute(sql`insert into saml_requests(id,value) values(${state + ':' + k},${v})`)
      return { value: v, createdAt: Date.now() }
    },
    getAsync: (k) => get(k, false),
    removeAsync: (k) => get(k, true),
    consumeAsync: (k) => get(k, true),
    async saveIfAbsentAsync(k, v) {
      return !!(
        await db.execute(
          sql`insert into saml_requests(id,value) values(${'assertion:' + k},${v}) on conflict do nothing returning id`,
        )
      ).rows.length
    },
  }
  try {
    const origin = new URL(base).origin
    const saml = new SAML({
      entryPoint,
      idpCert: cert.replace(/\\n/g, '\n'),
      issuer: origin,
      callbackUrl: origin + '/api/saml',
      audience: origin,
      cacheProvider,
      validateInResponseTo: ValidateInResponseTo.always,
      requestIdExpirationPeriodMs: 300000,
      maxAssertionAgeMs: 300000,
      wantAssertionsSigned: true,
      wantAuthnResponseSigned: true,
      rejectReplayedAssertions: true,
    })
    if (start)
      return new Response(null, {
        status: 302,
        headers: {
          location: await saml.getAuthorizeUrlAsync('', {}),
          'cache-control': 'no-store',
          'set-cookie': '__Host-linkify-saml=' + state + '; Secure; HttpOnly; SameSite=None; Path=/; Max-Age=300',
        },
      })
    const body = new URLSearchParams(await readBodyLimited(request, 512000))
    const { profile } = await saml.validatePostResponseAsync({ SAMLResponse: body.get('SAMLResponse') || '' })
    if (!profile?.nameID || profile.issuer !== issuer || !profile.inResponseTo) throw Error()
    const callback = origin + '/api/saml'
    const xml = new DOMParser()
    const envelope = xml.parseFromString(
      Buffer.from(body.get('SAMLResponse')!, 'base64').toString('utf8'),
      'application/xml',
    ).documentElement
    if (
      envelope.getAttribute('Destination') !== callback ||
      envelope.getAttribute('InResponseTo') !== profile.inResponseTo
    )
      throw Error()
    const assertion = xml.parseFromString(profile.getAssertionXml!(), 'application/xml')
    const recipients = assertion.getElementsByTagNameNS(
      'urn:oasis:names:tc:SAML:2.0:assertion',
      'SubjectConfirmationData',
    )
    if (
      recipients.length !== 1 ||
      recipients[0].getAttribute('Recipient') !== callback ||
      recipients[0].getAttribute('InResponseTo') !== profile.inResponseTo
    )
      throw Error()
    const [member] = (
      await db.execute<{ id: string }>(
        sql`select u.id from scim_identities s join active_members m on m.organization_id=s.organization_id and s.resource_id=m.user_id join "user" u on u.id=m.user_id join organizations o on o.id=m.organization_id where s.organization_id=${org} and o.integrations and o.identity and s.kind='Users' and s.external_id=${profile.nameID} and u.role='user' and m.role='member'`,
      )
    ).rows
    if (!member) throw Error()
    const ctx = await auth.$context
    const session = await ctx.internalAdapter.createSession(member.id)
    const signature = createHmac('sha256', ctx.secret).update(session.token).digest('base64')
    await auditEvent({ actorUserId: member.id, organizationId: org, action: 'auth.saml' })
    return new Response(null, {
      status: 303,
      headers: {
        location: origin + '/dashboard/workspaces?org=' + encodeURIComponent(org),
        'cache-control': 'no-store',
        'set-cookie':
          ctx.authCookies.sessionToken.name +
          '=' +
          encodeURIComponent(session.token + '.' + signature) +
          '; HttpOnly; Secure; SameSite=Lax; Path=/',
      },
    })
  } catch {
    return new Response('Organization sign-in failed. Restart sign-in or use local recovery.', { status: 403 })
  }
}
export const Route = createFileRoute('/api/saml')({ server: { handlers: { GET: handle, POST: handle } } })
