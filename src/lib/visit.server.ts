import { routeDecision, type Rule } from '~/lib/routing'
import { UAParser } from 'ua-parser-js'
import { and, eq, isNull, lt, or, sql } from 'drizzle-orm'
import { nanoid } from 'nanoid'
import { auth } from '~/lib/auth'
import { accountRestriction } from '~/lib/account-policy'
import { db } from '~/lib/db'
import { clicks, links, placements } from '~/lib/schema'
import { extractClickMeta } from '~/lib/analytics'
import { clientIp, sha256, verifyPassword } from '~/lib/keys'
import { hitLimit, resetLimit } from '~/lib/ratelimit'
import { BodyTooLargeError, readBodyLimited } from '~/lib/http'
import { evaluateRedirect, type LinkAvailability } from '~/lib/link-domain'
import type { ClickOutcome } from '~/lib/click-stats'
import { FOLD_PATH } from '~/lib/brand'

function page(title: string, body: string, status = 200) {
  return new Response(
    `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${title} · Linkify</title>
<style>
  :root { color-scheme: light dark; --bg: #ffffff; --fg: #182238; --muted: #58677d; --line: #dfe5ef; --field-line: #cbd4e4; --field: #ffffff;
          --brand: #304ccc; --on-brand: #ffffff; --ring: #304ccc; --chip: #edf1fa; --soft: #f6f8fc; --err: #b42318; --err-bg: #fdecea }
  @media (prefers-color-scheme: dark) {
    :root { --bg: #1a1e25; --fg: #e7eaf0; --muted: #b9c0cc; --line: #2c323c; --field-line: #424a57; --field: #15181d;
            --brand: #405ed7; --on-brand: #ffffff; --ring: #a7baff; --chip: #2f3540; --soft: #121519; --err: #ffb4ab; --err-bg: #3b1d22 }
  }
  * { box-sizing: border-box }
  body { margin: 0; min-height: 100dvh; display: grid; place-items: center; padding: 1.25rem;
         background: var(--soft); color: var(--fg); font: 16px/1.5 ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif;
         -webkit-font-smoothing: antialiased }
  main { width: 100%; max-width: 25rem; background: var(--bg); border: 1px solid var(--line); border-radius: 1.1rem; padding: 2rem }
  @media (max-width: 30rem) { main { padding: 1.5rem } }
  .mark { display: grid; place-items: center; width: 2.5rem; height: 2.5rem; margin-bottom: 1.75rem; border-radius: .6rem;
          background: #304ccc; color: #fff }
  h1 { font-size: 1.5rem; line-height: 1.2; letter-spacing: -.02em; margin: 0 0 .5rem; font-weight: 600; font-synthesis: none }
  p { color: var(--muted); margin: 0 0 1.5rem; text-wrap: pretty }
  code { font: .88em ui-monospace, "SF Mono", Menlo, monospace; color: var(--fg); background: var(--chip); padding: .15em .45em; border-radius: .35em; overflow-wrap: anywhere }
  form { display: grid; gap: .75rem }
  label { font-size: .875rem; font-weight: 500 }
  input { height: 2.75rem; padding: 0 .85rem; border-radius: .6rem; border: 1px solid var(--field-line); background: var(--field);
          color: var(--fg); font: inherit }
  input:focus-visible { outline: none; border-color: var(--ring); box-shadow: 0 0 0 3px color-mix(in srgb, var(--ring) 28%, transparent) }
  button:focus-visible { outline: 2px solid var(--ring); outline-offset: 2px }
  button { height: 2.75rem; border-radius: .6rem; border: 0; background: var(--brand); color: var(--on-brand);
           font: 600 1rem/1 inherit; font-family: inherit; cursor: pointer }
  button:hover { filter: brightness(1.08) }
  button:disabled, input:disabled { opacity: .55; cursor: not-allowed }
  .err { color: var(--err); background: var(--err-bg); padding: .6rem .75rem; border-radius: .6rem; font-size: .9rem; margin: 0 0 1rem }
  .foot { margin: 1.75rem 0 0; padding-top: 1rem; border-top: 1px solid var(--line); font-size: .85rem }
</style>
</head>
<body><main>
<div class="mark" aria-hidden="true"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="${FOLD_PATH}"/></svg></div>
${body}
<p class="foot">Short link powered by Linkify.</p>
</main></body>
</html>`,
    {
      status,
      headers: {
        'cache-control': 'private, no-store',
        'content-type': 'text/html; charset=utf-8',
        'content-security-policy':
          "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
        'x-content-type-options': 'nosniff',
        'referrer-policy': 'no-referrer',
      },
    },
  )
}

function redirectResponse(url: string) {
  return new Response(null, {
    status: 302,
    headers: {
      location: url,
      // Never let intermediaries cache a redirect — analytics must see every hit.
      'cache-control': 'private, no-cache, no-store, must-revalidate',
    },
  })
}

type VisitLink = { placementId?: string } & typeof links.$inferSelect & { collect: boolean; visitor: string | null }

function currentVisit(link: VisitLink) {
  return and(
    link.placementId
      ? sql`exists(select from placements where id=${link.placementId} and link_id=${link.id} and retired_at is null)`
      : undefined,
    eq(links.id, link.id),
    eq(links.revision, link.revision),
    link.organizationId && link.audience !== 'public'
      ? sql`'open' = any(link_rights(links, ${link.visitor}))`
      : undefined,
  )
}

async function recordClick(link: VisitLink, request: Request) {
  if (!link.collect && link.maxClicks === null) {
    const [valid] = await db.select({ id: links.id }).from(links).where(currentVisit(link))
    return valid ? ('recorded' as const) : ('denied' as const)
  }
  try {
    // Reserving the counter first makes max-click enforcement atomic even when
    // several redirects arrive at once.
    const [reserved] = await db
      .update(links)
      .set({ clickCount: sql`${links.clickCount} + 1` })
      .where(and(currentVisit(link), or(isNull(links.maxClicks), lt(links.clickCount, links.maxClicks))))
      .returning({ id: links.id })
    if (!reserved) return 'limit-reached' as const
    if (!link.collect) return 'recorded' as const
    try {
      const meta = extractClickMeta(request, { privacyEnabled: link.privacyEnabled })
      await db
        .insert(clicks)
        .values({ id: nanoid(), linkId: link.id, placementId: link.placementId, viaBackup: link.usingBackup, ...meta })
    } catch (error) {
      await db
        .update(links)
        .set({ clickCount: sql`greatest(${links.clickCount} - 1, 0)` })
        .where(eq(links.id, link.id))
        .catch(() => {})
      throw error
    }
    return 'recorded' as const
  } catch (err) {
    // Organization requests fail closed if the reservation could not verify access.
    console.error('click capture failed', err)
    return link.organizationId ? ('denied' as const) : ('failed' as const)
  }
}

/** Records a visit that didn't reach the destination. These don't count toward the click cap. */
async function recordVisit(link: VisitLink, request: Request, outcome: Exclude<ClickOutcome, 'redirected'>) {
  if (!link.collect) return
  const meta = extractClickMeta(request, { privacyEnabled: link.privacyEnabled })
  await db
    .insert(clicks)
    .values({ id: nanoid(), linkId: link.id, outcome, ...meta })
    .catch((err) => console.error('click capture failed', err))
}

/** Response for a link that can't redirect right now, and the outcome to record for the visit. */
function unavailable(link: typeof links.$inferSelect, availability: Exclude<LinkAvailability, { state: 'active' }>) {
  if (availability.fallbackUrl) {
    return { outcome: 'fallback', response: redirectResponse(availability.fallbackUrl) } as const
  }
  const messages = {
    paused: ['This link is paused', 'Its owner turned it off for now. Try again later, or ask whoever shared it.'],
    scheduled: [
      'This link isn’t open yet',
      `It starts working ${link.startsAt ? new Date(link.startsAt).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' }) + ' UTC' : 'later'}.`,
    ],
    expired: [
      'This link has expired',
      'Its owner set it to stop working after a certain date. Ask whoever shared it for a new one.',
    ],
    'limit-reached': [
      'This link has been used up',
      'Its owner limited how many times it can be opened, and that limit has been reached.',
    ],
  } as const
  const [title, message] = messages[availability.state]
  const status = availability.state === 'expired' ? 410 : 403
  return {
    outcome: 'blocked',
    response: page(title, `<h1>${title}</h1><p>${escapeHtml(message)}</p>`, status),
  } as const
}

/** Unavailable response for a link whose click cap filled up while this visit was in flight. */
const capReached = (link: typeof links.$inferSelect) =>
  unavailable(link, { state: 'limit-reached', fallbackUrl: link.expiredRedirectUrl })

function escapeHtml(value: string) {
  return value.replace(
    /[&<>"']/g,
    (char) =>
      ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      })[char]!,
  )
}

const passwordForm = (code: string, error = false, lockedRetrySec = 0) =>
  page(
    'Password required',
    `<h1>Password required</h1>
     <p>Enter the password for <code>/${escapeHtml(code)}</code> to continue.</p>
     ${lockedRetrySec > 0 ? `<p class="err" role="alert">Too many wrong attempts. Try again in ${Math.ceil(lockedRetrySec / 60)} min.</p>` : ''}
     ${!lockedRetrySec && error ? '<p class="err" role="alert">That password is wrong. Check it with the person who shared the link.</p>' : ''}
     <form method="POST">
       <label for="pw">Password</label>
       <input id="pw" type="password" name="password" maxlength="128" autocomplete="current-password" autofocus required ${lockedRetrySec > 0 ? 'disabled' : ''} />
       <button type="submit" ${lockedRetrySec > 0 ? 'disabled' : ''}>Continue</button>
     </form>`,
    lockedRetrySec > 0 ? 429 : error ? 401 : 200,
  )

// Brute-force guard for password-protected links: 5 failed attempts per
// link+IP within 15 minutes locks that IP out for the rest of the window.
const PW_LIMIT = 5
const PW_WINDOW_MS = 15 * 60 * 1000
const VISIT_LIMIT = 120
const VISIT_WINDOW_MS = 60 * 1000
const MAX_FORM_BYTES = 4 * 1024

function pwLimitKey(linkId: string, request: Request) {
  const ip = clientIp(request) ?? 'unknown'
  return `pw:${linkId}:${sha256(ip)}`
}

/** Per-IP visit limit, checked before anything is written for the visit. */
async function visitAllowed(link: typeof links.$inferSelect, request: Request) {
  const gate = await hitLimit(
    `visit:${link.id}:${sha256(clientIp(request) ?? 'unknown')}`,
    VISIT_LIMIT,
    VISIT_WINDOW_MS,
  )
  return gate.allowed
}

const tooManyRequests = () =>
  page(
    'Too many requests',
    '<h1>Slow down a little</h1><p>This link was opened too many times from your network in the last minute. Try again shortly.</p>',
    429,
  )

async function resolve(code: string) {
  const [link] = await db.select().from(links).where(eq(links.code, code))
  return link ?? null
}

const missing = () =>
  page(
    'Not found',
    '<h1>This link doesn’t exist</h1><p>Check the address for typos. It may also have been deleted or renamed by its owner.</p>',
    404,
  )

export async function visit(
  request: Request,
  code: string,
  submitted: boolean,
  placementId?: string,
  expectedId?: string,
  onSuccess?: (url: string, plain: boolean) => Promise<string>,
) {
  const row = placementId
    ? (
        await db
          .select({ link: links })
          .from(placements)
          .innerJoin(links, eq(links.id, placements.linkId))
          .where(
            and(eq(placements.id, placementId), isNull(placements.retiredAt), sql`${placements.printBase} is not null`),
          )
      )[0]?.link
    : await resolve(code)
  if (!row || (expectedId && row.id !== expectedId)) return missing()
  let visitor: string | null = null
  let collect = true
  let allowed = !row.organizationId
  if (row.organizationId) {
    if (row.audience !== 'public') {
      const session = await auth.api.getSession({ headers: request.headers })
      if (!session) {
        if (submitted) return missing()
        // A private link with no open grants has no audience, even after login.
        if (row.audience === 'private') {
          const grants = await db.execute(sql`select 1 from link_grants where link_id=${row.id}
            and permission='open' and (expires_at is null or expires_at>now()) limit 1`)
          if (!grants.rows.length) return missing()
        }
        return redirectResponse(
          '/login?redirect=' + encodeURIComponent(new URL(request.url).pathname + new URL(request.url).search),
        )
      }
      if (accountRestriction(session.user)) return missing()
      visitor = session.user.id
    }
    const { rows } = await db.execute<{ analytics: boolean }>(sql`
      select o.analytics from links l join organizations o on o.id=l.organization_id
      where l.id=${row.id} and l.revision=${row.revision}
      and (l.audience='public' or 'open'=any(link_rights(l,${visitor})))`)
    allowed = rows.length > 0
    collect = rows[0]?.analytics ?? false
  }
  const link: VisitLink = {
    ...row,
    placementId,
    visitor,
    collect,
    url: row.usingBackup && row.backupUrl ? row.backupUrl : row.url,
  }
  let decision = evaluateRedirect(link, { allowed, passwordVerified: false })
  if (decision.state === 'denied') return missing()
  if (!(await visitAllowed(link, request))) return tooManyRequests()
  if (submitted && (decision.state === 'password' || decision.state === 'redirect')) {
    if (!request.headers.get('content-type')?.toLowerCase().startsWith('application/x-www-form-urlencoded')) {
      return page('Unsupported request', '<h1>Unsupported request</h1>', 415)
    }
    const limitKey = pwLimitKey(link.id, request)
    // Every attempt is counted atomically *before* the password is
    // checked, so concurrent guesses can't slip past a stale read. A
    // locked-out IP is rejected even with the right password until the
    // window expires; success clears the counter below.
    const gate = await hitLimit(limitKey, PW_LIMIT, PW_WINDOW_MS)
    if (!gate.allowed) {
      return passwordForm(link.code, false, gate.retryAfterSec)
    }
    let password: string
    try {
      const body = await readBodyLimited(request, MAX_FORM_BYTES)
      password = new URLSearchParams(body).get('password') ?? ''
    } catch (error) {
      if (error instanceof BodyTooLargeError) {
        return page('Request too large', '<h1>Request too large</h1>', 413)
      }
      throw error
    }
    if (password.length > 128 || !link.passwordHash || !verifyPassword(password, link.passwordHash)) {
      await recordVisit(link, request, 'password_failed')
      return passwordForm(link.code, true)
    }
    await resetLimit(limitKey)
    decision = evaluateRedirect(link, { allowed, passwordVerified: true })
    if (decision.state === 'denied') return missing()
  }
  if (decision.state === 'password') return passwordForm(link.code)
  if (decision.state !== 'redirect') {
    if (!(await db.select({ id: links.id }).from(links).where(currentVisit(link))).length) return missing()
    const inactive = unavailable(link, decision)
    await recordVisit(link, request, inactive.outcome)
    return inactive.response
  }
  const result = await recordClick(link, request)
  if (result === 'denied') return missing()
  if (result === 'limit-reached') {
    if (!(await db.select({ id: links.id }).from(links).where(currentVisit(link))).length) return missing()
    const capped = capReached(link)
    await recordVisit(link, request, capped.outcome)
    return capped.response
  }
  const finish = async (url: string, plain = false) => redirectResponse(onSuccess ? await onSuccess(url, plain) : url)
  const rules = link.rules as Rule[]
  if (!rules.length || link.usingBackup) return finish(decision.url, !link.usingBackup)
  const ua = request.headers.get('user-agent')
  const consent = process.env.ROUTING_RETURNING === 'on' && request.headers.get('x-linkify-consented') === 'yes'
  return finish(
    routeDecision(
      decision.url,
      rules,
      {
        device: ua ? (UAParser(ua).device.type ?? 'desktop') : 'unknown',
        region: request.headers.get('x-vercel-ip-country') ?? 'unknown',
        language: request.headers.get('accept-language')?.split(/[-,;]/)[0],
        returning:
          consent && !link.privacyEnabled ? (request.headers.get('x-linkify-returning') ?? 'unknown') : 'unknown',
      },
      new Date(),
    ).url,
  )
}
