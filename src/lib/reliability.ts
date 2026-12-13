import { isIPv4 } from 'node:net'

/** Only globally routed IPv4 answers are eligible for outbound jobs. */
export function publicAddress(ip: string) {
  if (!isIPv4(ip)) return false
  const [a, b, c] = ip.split('.').map(Number)
  return !(
    a === 0 ||
    a === 10 ||
    a === 127 ||
    a >= 224 ||
    (a === 100 && b >= 64 && b < 128) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && (b === 168 || b === 0 || (b === 88 && c === 99))) ||
    (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) ||
    (a === 203 && b === 0 && c === 113)
  )
}

export function healthTransition(
  state: { failures: number; successes: number; autoReturn: boolean; usingBackup: boolean },
  healthy: boolean,
  backupHealthy: boolean,
) {
  const failures = healthy ? 0 : state.failures + 1
  const successes = healthy ? state.successes + 1 : 0
  const usingBackup = state.usingBackup ? !(successes >= 2 && state.autoReturn) : failures >= 3 && backupHealthy
  const kind =
    usingBackup !== state.usingBackup
      ? usingBackup
        ? 'failover'
        : 'recovered'
      : failures === 3
        ? 'outage'
        : successes === 2 && !usingBackup
          ? 'healthy'
          : null
  return { failures, successes, usingBackup, kind }
}

type ExportLink = {
  protected?: boolean
  rules?: unknown
  code: string
  url: string
  status: string
  passwordHash: string | null
  startsAt: Date | null
  expiresAt: Date | null
  maxClicks: number | null
  organizationId: string | null
  audience: string
  backupUrl: string | null
}
export const exportFormats = ['nginx', 'caddy', 'cloudflare', 'netlify', 'vercel', 'html', 'snapshot'] as const
export function portableConfig(rows: ExportLink[], format: (typeof exportFormats)[number]) {
  const manifest: { code: string; reason: string }[] = []
  const lines: string[] = []
  const routes: Record<string, string> = Object.create(null)
  for (const l of rows) {
    let u: URL
    try {
      u = new URL(l.url)
    } catch {
      manifest.push({ code: l.code, reason: 'Invalid destination' })
      continue
    }
    const reason = l.protected
      ? 'Approval required'
      : l.organizationId && l.audience !== 'public'
        ? 'Restricted audience'
        : (Array.isArray(l.rules) && l.rules.length) ||
            l.status !== 'active' ||
            l.passwordHash ||
            l.startsAt ||
            l.expiresAt ||
            l.maxClicks !== null ||
            l.backupUrl
          ? 'Requires live policy'
          : !['http:', 'https:'].includes(u.protocol) ||
              u.username ||
              u.password ||
              u.search ||
              u.hash ||
              !/^[\w-]+$/.test(l.code) ||
              /[\s"{}$\\`]/.test(l.url)
            ? 'Potential secret or unsupported syntax'
            : 'Exported'
    manifest.push({ code: l.code, reason })
    if (reason === 'Exported') routes[l.code] = u.href
    if (reason === 'Exported')
      lines.push(
        format === 'nginx'
          ? 'location = /' + l.code + ' { return 302 "' + l.url + '"; }'
          : 'redir /' + l.code + ' "' + l.url + '" 302',
      )
  }
  const entries = Object.entries(routes)
  const data = JSON.stringify(routes).replaceAll('<', '\\u003c')
  let config = lines.join('\n')
  if (format === 'snapshot') config = data
  if (format === 'netlify') config = entries.map(([code, url]) => '/' + code + ' ' + url + ' 302!').join('\n')
  if (format === 'vercel')
    config = JSON.stringify(
      { redirects: entries.map(([code, url]) => ({ source: '/' + code, destination: url, permanent: false })) },
      null,
      2,
    )
  if (format === 'cloudflare')
    config =
      'const routes=JSON.parse(' +
      JSON.stringify(data) +
      ');export default {fetch(req){const code=new URL(req.url).pathname.slice(1);return Object.hasOwn(routes,code)?new Response(null,{status:302,headers:{location:routes[code],"cache-control":"no-store"}}):new Response("Unavailable",{status:404})}}'
  if (format === 'html')
    config =
      '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Link recovery</title><style>body{font:18px system-ui;margin:12vh auto;max-width:32rem;padding:1rem}input,button{padding:.75rem;font:inherit;max-width:100%}</style><h1>Link recovery</h1><form><input aria-label="Short code" required placeholder="Short code"><button>Open link</button></form><p role="status"></p><script>const routes=JSON.parse(' +
      JSON.stringify(data).replaceAll('<', '\\u003c') +
      ');function visit(code){if(Object.hasOwn(routes,code))location.replace(routes[code]);else document.querySelector("p").textContent="Link unavailable"}document.querySelector("form").onsubmit=e=>{e.preventDefault();visit(document.querySelector("input").value)};if(location.pathname.length>1)visit(location.pathname.slice(1))</script>'
  return { manifest, config }
}
