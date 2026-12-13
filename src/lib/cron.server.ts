import { createHash, timingSafeEqual } from 'node:crypto'

export function authorized(request: Request) {
  const expected = process.env.CRON_SECRET
  const provided = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '')
  if (!expected || expected.length < 32 || !provided) return false
  return timingSafeEqual(createHash('sha256').update(expected).digest(), createHash('sha256').update(provided).digest())
}
