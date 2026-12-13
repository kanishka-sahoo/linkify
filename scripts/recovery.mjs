import { readFileSync, writeFileSync, renameSync } from 'node:fs'
import { createPrivateKey, createPublicKey, sign, verify } from 'node:crypto'
import { createServer } from 'node:http'
import pg from 'pg'
import { portableConfig } from '../src/lib/reliability.ts'
const [cmd, file] = process.argv.slice(2)
const ttl = Number(process.env.RECOVERY_TTL_SECONDS)
if (!file || !Number.isInteger(ttl) || ttl < 1 || ttl > 3600)
  throw Error('Explicitly accept 1–3600 seconds of staleness with RECOVERY_TTL_SECONDS and supply a snapshot path')
const env = process.env
if (cmd === 'sign') {
  const key = createPrivateKey(readFileSync(env.RECOVERY_PRIVATE_KEY))
  if (key.asymmetricKeyType !== 'ed25519' || !env.DATABASE_URL)
    throw Error('Use an Ed25519 signing key and DATABASE_URL')
  const client = new pg.Client({ connectionString: env.DATABASE_URL })
  await client.connect()
  try {
    const { rows } = await client.query(
      'select code,url,status,rules,password_hash "passwordHash",starts_at "startsAt",expires_at "expiresAt",max_clicks "maxClicks",organization_id "organizationId",audience,backup_url "backupUrl" from links where not protected_link(links)',
    )
    const { config, manifest } = portableConfig(rows, 'snapshot')
    const data = JSON.stringify({ issued: Date.now(), ttl, routes: JSON.parse(config) })
    const tmp = file + '.' + process.pid
    writeFileSync(tmp, JSON.stringify({ data, signature: sign(null, Buffer.from(data), key).toString('base64') }), {
      mode: 0o600,
      flag: 'wx',
    })
    renameSync(tmp, file)
    console.log('Eligible redirects', manifest.filter((m) => m.reason === 'Exported').length)
  } finally {
    await client.end()
  }
} else {
  const key = createPublicKey(readFileSync(env.RECOVERY_PUBLIC_KEY))
  let newest = 0,
    previous,
    cache
  function load() {
    const raw = readFileSync(file, 'utf8')
    if (raw !== previous) {
      const { data, signature } = JSON.parse(raw)
      if (
        key.asymmetricKeyType !== 'ed25519' ||
        !verify(null, Buffer.from(data), key, Buffer.from(signature, 'base64'))
      )
        throw Error('Invalid signature')
      const payload = JSON.parse(data)
      if (
        !Number.isSafeInteger(payload.issued) ||
        payload.issued < newest ||
        payload.issued > Date.now() ||
        !Number.isInteger(payload.ttl) ||
        payload.ttl < 1 ||
        payload.ttl > ttl
      )
        throw Error('Invalid snapshot window')
      newest = payload.issued
      cache = payload
      previous = raw
    }
    if (Date.now() >= cache.issued + cache.ttl * 1000) throw Error('Snapshot expired')
    return cache.routes
  }
  if (cmd === 'verify') console.log('Verified', Object.keys(load()).length)
  else if (cmd === 'serve')
    createServer((req, res) => {
      res.setHeader('cache-control', 'no-store')
      try {
        const routes = load()
        const code = req.url.split('?')[0].slice(1)
        if (['GET', 'HEAD'].includes(req.method) && Object.hasOwn(routes, code))
          return res.writeHead(302, { location: routes[code] }).end()
        res.writeHead(404).end('Unavailable')
      } catch {
        res.writeHead(503).end('Recovery snapshot unavailable')
      }
    }).listen(Number(env.PORT || 3400), env.HOST || '127.0.0.1')
  else throw Error('Use sign, verify or serve')
}
