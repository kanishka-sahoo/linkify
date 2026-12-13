import { checkDesign, standardDesign, type Design } from './qr-studio.ts'
export const catalog = [
  { api: 1, version: 1, kind: 'theme', name: 'Pine', colors: ['#edf4ea', '#162e25', '#245440', '#9ac797', '#ffffff'] },
  {
    api: 1,
    version: 1,
    kind: 'qr',
    name: 'Blueprint',
    style: { ...standardDesign, ink: '#172957', end: '#2451bc', gradient: true, frame: true, caption: 'Scan to open' },
  },
]
function check(v: unknown, msg: string): asserts v {
  if (!v) throw Error(msg)
}
export function manifest(input: unknown) {
  const m = input as { api: number; version: number; name: string; kind: string; colors: string[]; style: Design }
  check(
    m?.api === 1 &&
      Number.isSafeInteger(m.version) &&
      m.version > 0 &&
      typeof m.name === 'string' &&
      /^[\w -]{1,48}$/.test(m.name),
    'Incompatible package',
  )
  const base = { name: m.name, api: 1, version: m.version }
  check(
    Object.keys(m).every((k) => [...Object.keys(base), 'kind', m.kind === 'theme' ? 'colors' : 'style'].includes(k)),
    'Unexpected capability',
  )
  if (m.kind === 'qr') {
    check(m.style && !m.style.logo, 'Templates cannot include files')
    return { ...base, kind: 'qr', style: checkDesign(m.style) }
  }
  check(
    m.kind === 'theme' &&
      Array.isArray(m.colors) &&
      m.colors.length === 5 &&
      m.colors.every((c) => typeof c === 'string' && /^#[a-f0-9]{6}$/i.test(c)),
    'Use five hex colours',
  )
  return { ...base, kind: 'theme', colors: m.colors }
}
export function parameter(url: string, type: string, value: string) {
  check(
    type === 'number' ? /^\d{1,15}$/.test(value) : type === 'slug' && /^[a-zA-Z0-9_-]{1,64}$/.test(value),
    'Invalid shortcut parameter',
  )
  const u = new URL(url)
  u.pathname = u.pathname.replace(/\/$/, '') + '/' + encodeURIComponent(value)
  return u.href
}
export function metrics(counts: Record<string, number>, spend?: number) {
  const n = counts.visit || 0,
    c = counts.conversion || 0
  const p = c / n,
    z = 1.96,
    mid = p + (z * z) / (2 * n),
    margin = z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))
  return {
    visits: n,
    conversions: c,
    cost: spend && c ? (spend / c).toFixed(2) : '—',
    roi: spend && counts.revenue != null ? ((counts.revenue / spend - 1) * 100).toFixed(1) + '%' : '—',
    interval:
      n && c <= n
        ? [mid - margin, mid + margin].map((v) => ((100 * v) / (1 + (z * z) / n)).toFixed(1) + '%').join(' – ')
        : '—',
  }
}
export const recipes = [
  ['Click milestone', 'clicks', 10000, 'webhook'],
  ['Outage review', 'failure', 3, 'propose'],
  ['Campaign end', 'ended', 1, 'propose'],
  ['Employee handover', 'departure', 1, 'reassign'],
  ['Inactivity review', 'inactive', 180, 'notify'],
] as const
