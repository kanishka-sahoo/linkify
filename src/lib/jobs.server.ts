import { deliverReports } from './reports.server'
import { createHmac } from 'node:crypto'
import { sql, eq, and } from 'drizzle-orm'
import { db } from './db'
import { operations } from './schema'
import { sha256 } from './keys'
import { parseRows } from './csv'
import { nanoid } from 'nanoid'

export function previewCsv(csv: string) {
  const [header, ...lines] = parseRows(csv)
  if (header?.join(',').trim().toLowerCase() !== 'email,action,role' || !lines.length || lines.length > 10000)
    throw Error('Use email,action,role with 1–10,000 rows')
  const seen = new Set<string>()
  const rows = lines
    .map((line, i) => {
      const [email, action, role] = line.map((s) => s.trim().toLowerCase())
      if (
        line.length !== 3 ||
        !/^\S+@\S+\.\S+$/.test(email) ||
        !['invite', 'role'].includes(action) ||
        !['member', 'guest'].includes(role)
      )
        throw Error('Invalid row ' + (i + 2))
      if (seen.has(email)) return null
      seen.add(email)
      return { email, action, role }
    })
    .filter((r) => !!r)
  return { rows, duplicates: lines.length - rows.length }
}
function invite(id: string, index: number) {
  return createHmac('sha256', process.env.BETTER_AUTH_SECRET!)
    .update('bulk:' + id + ':' + index)
    .digest('hex')
}
export async function processBatch(id: string, cursor: number) {
  const tokens = Object.fromEntries(Array.from({ length: 25 }, (_, i) => [cursor + i, sha256(invite(id, cursor + i))]))
  return (await db.execute(sql`select process_operation(${id},${JSON.stringify(tokens)}::jsonb) processed`)).rows[0]
}
export async function runJobs() {
  await db.execute(sql`select publish_due(),fire_flows()`)
  await db.execute(sql`select run_sequences()`)
  await deliverReports()
  const jobs = await db
    .select({ id: operations.id, cursor: operations.cursor })
    .from(operations)
    .where(eq(operations.state, 'running'))
    .orderBy(operations.createdAt)
    .limit(5)
  for (const j of jobs) await processBatch(j.id, j.cursor)
  return jobs.length
}
export async function jobCommand(actor: string, org: string, action: string, id: string, csv: string) {
  if (action === 'import') {
    const preview = previewCsv(csv)
    const key = nanoid()
    await db.insert(operations).values({ id: key, actor, organizationId: org, rows: preview.rows })
    return { ...preview, id: key }
  }
  const where = and(eq(operations.id, id), eq(operations.actor, actor), eq(operations.organizationId, org))
  const [j] = await db.select().from(operations).where(where)
  if (!j) throw Error('Job unavailable')
  if (action === 'results') {
    const results = j.results as string[]
    return (j.rows as { email: string }[]).map((row, i) => ({
      ...row,
      result: results[i] ?? 'pending',
      token: results[i] === 'invited' ? invite(id, i) : undefined,
    }))
  }
  const allowed: Record<string, string[]> = {
    start: ['draft', 'paused', 'blocked'],
    pause: ['running'],
    cancel: ['draft', 'running', 'paused', 'blocked'],
    step: ['running'],
  }
  if (!allowed[action]?.includes(j.state)) throw Error('Job state changed')
  if (action === 'step') return processBatch(id, j.cursor)
  const state = action === 'start' ? 'running' : action === 'pause' ? 'paused' : 'cancelled'
  await db
    .update(operations)
    .set({ state })
    .where(and(where, eq(operations.state, j.state)))
  return { state }
}
