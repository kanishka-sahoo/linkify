import { AwsClient } from 'aws4fetch'
import { mkdir, readFile, writeFile, unlink } from 'node:fs/promises'
import { isAbsolute, join } from 'node:path'
import { sql } from 'drizzle-orm'
import { nanoid } from 'nanoid'
import { actor, need, rows, str } from './platform.server'
import { hashPassword, verifyPassword, clientIp } from './keys'
import { hitLimit } from './ratelimit'
import { validateUrl } from './link-domain'
const env = process.env
function backend() {
  return env.SHARE_S3_URL ? 's3' : env.SHARE_DIRECTORY ? 'local' : 'database'
}
async function objectStore(id: string, storage: string, method: 'GET' | 'PUT' | 'DELETE', content?: string) {
  need(/^[\w-]{32}$/.test(id))
  if (storage === 'local') {
    const dir = env.SHARE_DIRECTORY
    need(dir && isAbsolute(dir) && !env.VERCEL && !env.AWS_LAMBDA_FUNCTION_NAME, 'Configure persistent private storage')
    const file = join(dir, id)
    if (method === 'GET') return readFile(file, 'utf8')
    if (method === 'PUT') {
      await mkdir(dir, { recursive: true, mode: 0o700 })
      await writeFile(file, content!, { flag: 'wx', mode: 0o600 })
    } else
      await unlink(file).catch((e) => {
        if (e.code !== 'ENOENT') throw e
      })
  } else {
    need(env.SHARE_S3_URL?.startsWith('https://') && env.SHARE_S3_KEY && env.SHARE_S3_SECRET)
    const client = new AwsClient({
      accessKeyId: env.SHARE_S3_KEY,
      secretAccessKey: env.SHARE_S3_SECRET,
      region: env.SHARE_S3_REGION || 'us-east-1',
      service: 's3',
      retries: 1,
    })
    const r = await client.fetch(env.SHARE_S3_URL!.replace(/\/$/, '') + '/' + id, {
      method,
      body: content,
      redirect: 'error',
      signal: AbortSignal.timeout(10000),
    })
    need(r.ok || (method === 'DELETE' && r.status === 404), 'Storage unavailable')
    if (method === 'GET') return r.text()
  }
}
export async function cleanShares() {
  await rows(
    sql`delete from secure_shares where expires<=now() or remaining=0 or remaining=-1 and created<now()-interval '1 hour'`,
  )
  for (const s of await rows(sql`select * from share_cleanup limit 100`))
    try {
      await objectStore(s.id, s.backend, 'DELETE')
      await rows(sql`delete from share_cleanup where id=${s.id}`)
    } catch {
      /* Retry on the next cleanup tick. */
    }
}
export async function shareCommand(request: Request, d: Record<string, string>) {
  need(process.env.LINKIFY_SHARING !== 'off')
  if (d.action === 'reveal') {
    need(!request.headers.has('range'))
    const id = str(d.id, 32)
    need((await hitLimit('reveal:' + id + clientIp(request), 12, 60000)).allowed)
    const [s] = await rows(
      sql`select s.* from secure_shares s join "user" u on s.owner=u.id where s.id=${id} and s.remaining>0 and s.expires>now() and u.deactivated_at is null and u.role<>'guest'`,
    )
    need(s && (!s.encrypted || d.hasKey === 'yes'))
    if (s.recipient) {
      const u = await actor(request.headers)
      need(
        u.emailVerified &&
          (s.recipient === u.email.toLowerCase() || s.recipient === '@' + u.email.toLowerCase().split('@')[1]),
      )
    }
    if (s.password)
      need(typeof d.password === 'string' && d.password.length <= 128 && verifyPassword(d.password, s.password))
    const value = s.backend === 'database' ? s.content : await objectStore(s.id, s.backend, 'GET')
    need(value && Buffer.byteLength(value) === s.bytes)
    const [grant] = await rows(
      sql`update secure_shares set remaining=remaining-1,content=case when remaining=1 then null else content end where id=${id} and expires>now() and remaining>0 returning remaining`,
    )
    need(grant)
    if (!grant.remaining && s.backend !== 'database') await objectStore(id, s.backend, 'DELETE').catch(() => {})
    return { value, encrypted: s.encrypted }
  }
  const { id: uid } = await actor(request.headers)
  if (d.action === 'list')
    return {
      backend: backend(),
      shares: await rows(
        sql`select id,name,remaining,encrypted,expires,recipient,bytes from secure_shares where owner=${uid} and expires>now() and remaining>0 order by created desc`,
      ),
    }
  if (d.action === 'revoke') {
    await rows(sql`update secure_shares set remaining=0,content=null where id=${d.id} and owner=${uid}`)
    await cleanShares()
    return {}
  }
  need(d.action === 'create' && (await hitLimit('share:' + uid, 30, 3600000)).allowed)
  const name = str(d.name, 80),
    content = str(d.value, 3000000),
    encrypted = d.encrypted === 'yes'
  const recipient = str(d.recipient || '', 255, true).toLowerCase()
  need(!recipient || /^[^\s@]*@[^\s@]+\.[^\s@]+$/.test(recipient), 'Enter an email or @domain')
  const hours = Number(d.hours),
    uses = Number(d.uses),
    bytes = Buffer.byteLength(content)
  need(
    Number.isInteger(hours) &&
      hours > 0 &&
      hours <= 720 &&
      Number.isInteger(uses) &&
      uses > 0 &&
      uses <= 100 &&
      bytes <= 3000000,
    'Limit is 30 days, 100 uses and 3 MB per bundle',
  )
  if (encrypted) need(/^[\w-]+\.[\w-]+$/.test(content))
  else {
    const bundle = JSON.parse(content)
    need(
      typeof bundle.note === 'string' &&
        bundle.note.length <= 30000 &&
        Array.isArray(bundle.links) &&
        bundle.links.length <= 20 &&
        Array.isArray(bundle.files) &&
        bundle.files.length <= 10,
    )
    bundle.links.forEach((v: unknown) => validateUrl(v))
    for (const f of bundle.files)
      need(typeof f.name === 'string' && f.name.length <= 180 && typeof f.data === 'string' && /^[\w-]+$/.test(f.data))
  }
  need(!d.password || (typeof d.password === 'string' && d.password.length <= 128))
  const password = d.password ? hashPassword(d.password) : null
  const storage = backend(),
    id = nanoid(32)
  const [created] =
    await rows(sql`insert into secure_shares(id,owner,name,recipient,password,remaining,backend,bytes,content,encrypted,expires)
 select ${id},${uid},${name},${recipient || null},${password},${storage === 'database' ? uses : -1},${storage},${bytes},${storage === 'database' ? content : null},${encrypted},now()+${hours}*interval '1 hour' where (select coalesce(sum(bytes),0) from secure_shares where owner=${uid} and expires>now() and remaining<>0)+${bytes}<=50000000 returning id`)
  need(created, '50 MB share quota reached')
  if (storage !== 'database') {
    await objectStore(id, storage, 'PUT', content)
    const result = await rows(
      sql`update secure_shares set remaining=${uses} where id=${id} and remaining=-1 returning id`,
    )
    if (!result.length) {
      await objectStore(id, storage, 'DELETE')
      throw Error('Retry upload')
    }
  }
  return { id }
}
