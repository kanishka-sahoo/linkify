import { lookup } from 'node:dns/promises'
import { request as http } from 'node:http'
import { request as https } from 'node:https'
import { createHash, createHmac } from 'node:crypto'
import { sql } from 'drizzle-orm'
import { db } from './db'
import { healthTransition, publicAddress } from './reliability'

/** Pin the checked DNS answer for this connection, preserving hostname and TLS verification. */
export async function send(url: URL, payload?: { body: string; signature: string }) {
  if (
    url.username ||
    url.password ||
    url.port ||
    !['https:', 'http:'].includes(url.protocol) ||
    (payload && url.protocol !== 'https:')
  )
    throw new Error('Unsupported address')
  const { address } = await lookup(url.hostname, { family: 4 })
  if (!publicAddress(address)) throw new Error('Not a public endpoint')
  const request = url.protocol === 'https:' ? https : http
  return new Promise<{ status: number; location?: string; text: string }>((resolve, reject) => {
    const req = request(
      url,
      {
        method: payload ? 'POST' : 'GET',
        agent: false,
        family: 4,
        signal: AbortSignal.timeout(5000),
        lookup: (_name, _opts, done) => done(null, address, 4),
        headers: payload
          ? { 'content-type': 'application/json', 'x-linkify-signature': payload.signature }
          : { 'user-agent': 'Linkify Health/1.0' },
      },
      (res) => {
        const buffers: Buffer[] = []
        let size = 0
        const finish = () =>
          resolve({
            status: res.statusCode ?? 0,
            location: res.headers.location,
            text: Buffer.concat(buffers).toString(),
          })
        res.on('data', (chunk: Buffer) => {
          buffers.push(chunk.subarray(0, 262144 - size))
          size += chunk.length
          if (size >= 262144) {
            finish()
            res.destroy()
          }
        })
        res.once('end', finish)
        res.once('error', reject)
      },
    )
    req.once('error', reject)
    req.end(payload?.body)
  })
}

async function probe(raw: string, expected: string | null, capture?: (host: string, text: string) => void) {
  try {
    let url = new URL(raw)
    const seen = new Set<string>()
    for (let i = 0; i < 5; i++) {
      if (seen.has(url.href)) return 'Redirect loop'
      seen.add(url.href)
      const r = await send(url)
      if (r.status >= 300 && r.status < 400 && r.location) {
        url = new URL(r.location, url)
        continue
      }
      if (r.status < 200 || r.status >= 300) return 'HTTP ' + r.status
      capture?.(url.host, r.text)
      return expected && !r.text.includes(expected) ? 'Expected text missing' : 'OK'
    }
    return 'Too many redirects'
  } catch {
    return 'Connection, address or TLS failure'
  }
}

export async function runChecks(id?: string) {
  // Moving the due time atomically leases the work, including after a worker crash.
  const { rows } = await db.execute<{
    id: string
    url: string
    revision: number
    backup_url: string | null
    backups: string[]
    expected: string | null
    failures: number
    successes: number
    using_backup: boolean
    auto_return: boolean
    baseline: string | null
    destination_host: string | null
    archive: boolean
    public_page: boolean
    lease: string
  }>(sql`
    with due as (select link_id from monitors where ${id ? sql`link_id=${id}` : sql`next_check<=now()`}
      order by next_check limit 6 for update skip locked)
    update monitors m set next_check=now()+interval '10 minutes' from due,links l
    where m.link_id=due.link_id and l.id=m.link_id
    returning m.baseline,m.destination_host,m.archive,(l.password_hash is null and (l.organization_id is null or (l.audience='public' and exists(select from organizations where id=l.organization_id and integrations)))) public_page,l.id,l.url,l.revision,l.backup_url,l.using_backup,m.backups,m.expected,m.failures,m.successes,m.auto_return,m.next_check::text lease`)
  await Promise.all(
    rows.map(async (r) => {
      let host = '',
        text = ''
      const result = await probe(r.url, r.expected, (h, t) => {
        host = h
        text = t
      })
      const digest = createHash('sha256').update(text.replace(/\s+/g, ' ')).digest('hex')
      const drift =
        result !== 'OK'
          ? null
          : r.destination_host && host !== r.destination_host
            ? 'Host changed'
            : r.baseline && digest !== r.baseline
              ? 'Content changed'
              : null
      const endpoint = process.env.ARCHIVE_ENDPOINT
      const archiveKey = process.env.ARCHIVE_SECRET
      let archiveFailed = false
      if (
        result === 'OK' &&
        r.archive &&
        r.public_page &&
        endpoint &&
        archiveKey &&
        !new URL(r.url).search &&
        digest !== r.baseline
      ) {
        const body = JSON.stringify({ linkId: r.id, digest, host, text })
        const capture = await send(new URL(endpoint), {
          body,
          signature: createHmac('sha256', archiveKey).update(body).digest('hex'),
        }).catch(() => null)
        archiveFailed = !capture || capture.status < 200 || capture.status >= 300
      }
      let backup: string | null = null
      if (r.failures >= 2 && result !== 'OK') {
        for (const candidate of r.backups) {
          if ((await probe(candidate, null)) === 'OK') {
            backup = candidate
            break
          }
        }
      }
      const backupOk = backup !== null
      const next = healthTransition(
        { ...r, autoReturn: r.auto_return, usingBackup: r.using_backup },
        result === 'OK',
        backupOk,
      )
      const chosen = next.usingBackup ? (backup ?? r.backup_url) : (r.backups[0] ?? null)
      await db.execute(sql`
      with checked as (
        update monitors m set last_check=now(),last_result=${drift || result},baseline=case when ${result}='OK' and not ${archiveFailed} then ${digest} else baseline end,destination_host=case when ${result}='OK' then ${host} else destination_host end,failures=${next.failures},successes=${next.successes}
        from links l where m.link_id=l.id and l.id=${r.id} and l.revision=${r.revision} and m.next_check=${r.lease}::timestamp
        returning m.link_id,m.webhook
      ), switched as (
        update links set using_backup=${next.usingBackup},backup_url=${chosen},changed_by=null,change_reason='Health check',updated_at=now()
        where id in (select link_id from checked) and revision=${r.revision} and (using_backup<>${next.usingBackup} or backup_url is distinct from ${chosen}::text)
      )
      insert into link_events(id,link_id,kind,next_attempt)
        select gen_random_uuid()::text,link_id,notice.kind,case when webhook is not null then now() end
        from checked cross join (values (${next.kind}::text),(${drift}::text),(${archiveFailed ? 'Archive failed' : null}::text)) notice(kind)
        where notice.kind is not null`)
    }),
  )
  return rows.length
}

export async function deliverEvents() {
  const { rows } = await db.execute<{
    id: string
    link_id: string
    kind: string
    webhook: string
    secret: string
    attempts: number
  }>(sql`
    with due as (select e.id from link_events e join links l on l.id=e.link_id
      where ((e.kind not like '% · webhook' and e.kind not in ('expiry','ended','failure','departure','clicks','spike','inactive')) or exists(select from automations a where a.id=e.id and not a.paused and flow_allowed(a,l)))
      and next_attempt<=now() and delivered_at is null and attempts<5
      and (l.organization_id is null or exists(select 1 from organizations o where o.id=l.organization_id and o.integrations))
      order by next_attempt limit 12 for update of e skip locked)
    update link_events e set attempts=attempts+1,next_attempt=now()+interval '5 minutes'*(attempts+1)
      from due,monitors m where e.id=due.id and e.link_id=m.link_id and m.webhook is not null
      returning e.id,e.link_id,e.kind,e.attempts,m.webhook,m.secret`)
  await Promise.all(
    rows.map(async (e) => {
      const body = JSON.stringify({ id: e.id, linkId: e.link_id, event: e.kind })
      const signature = createHmac('sha256', e.secret).update(body).digest('hex')
      try {
        const response = await send(new URL(e.webhook), { body, signature })
        if (response.status >= 200 && response.status < 300)
          await db.execute(sql`update link_events set delivered_at=now(),next_attempt=null where id=${e.id}`)
      } catch {
        /* The durable delivery stays pending for the next run. */
      }
    }),
  )
  return rows.length
}
