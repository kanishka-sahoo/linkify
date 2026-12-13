/** Optional long-running scheduler. PostgreSQL owns the queue and coordinates concurrent workers. */
import { setTimeout as wait } from 'node:timers/promises'

const base = new URL(process.env.APP_BASE_URL)
if (base.protocol !== 'https:' && !['127.0.0.1', 'localhost', '[::1]'].includes(base.hostname)) {
  throw new Error('Use HTTPS for a remote Linkify server')
}
const secret = process.env.CRON_SECRET
if (!secret || secret.length < 32) throw new Error('Set CRON_SECRET to at least 32 characters')
const url = new URL('/api/internal/monitor', base)
do {
  try {
    const response = await fetch(url, {
      headers: { authorization: 'Bearer ' + secret },
      redirect: 'error',
      signal: AbortSignal.timeout(90000),
    })
    if (!response.ok) throw new Error('Monitor returned HTTP ' + response.status)
    console.log(new Date().toISOString(), await response.json())
  } catch (error) {
    console.error('Monitor run failed', error.message)
    if (process.argv.includes('--once')) process.exitCode = 1
  }
  if (process.argv.includes('--once')) break
  await wait(60000)
} while (true)
