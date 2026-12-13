import { validateUrl } from './link-domain.ts'

export type Rule = {
  device?: string
  language?: string
  region?: string
  after?: string
  before?: string
  returning?: string
  url: string
}
export type Context = { device?: string; language?: string; region?: string; returning?: string }
const dimensions = ['device', 'language', 'region', 'returning'] as const
export function parseRules(raw: unknown): Rule[] {
  if (!Array.isArray(raw) || raw.length > 30) throw Error('Use an array of up to 30 routing rules')
  const result: Rule[] = []
  for (const value of raw) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw Error('Invalid rule')
    const rule: Rule = { url: validateUrl(value.url) }
    for (const [key, v] of Object.entries(value)) {
      if (key === 'url') continue
      if (typeof v !== 'string' || !v || v.length > 48) throw Error('Invalid routing value')
      if (key === 'before' || key === 'after') rule[key] = new Date(v).toISOString()
      else if (dimensions.includes(key as (typeof dimensions)[number])) Object.assign(rule, { [key]: v.toLowerCase() })
      else throw Error('Unknown routing condition ' + key)
    }
    if (rule.before && rule.after && rule.before <= rule.after) throw Error('Empty time range')
    if (
      result.some(
        (prev) =>
          dimensions.every((k) => !prev[k] || prev[k] === rule[k]) &&
          (!prev.before || (!!rule.before && prev.before >= rule.before)) &&
          (!prev.after || (!!rule.after && prev.after <= rule.after)),
      )
    )
      throw Error('Rule ' + (result.length + 1) + ' is shadowed by an earlier rule')
    result.push(rule)
  }
  return result
}
export function routeDecision(url: string, rules: Rule[], context: Context, now: Date) {
  const trace: string[] = []
  const time = now.toISOString()
  for (const [i, rule] of rules.entries()) {
    const miss =
      dimensions.find((k) => rule[k] && rule[k] !== (context[k] || 'unknown').toLowerCase()) ||
      (rule.after && time < rule.after ? 'before start' : rule.before && time >= rule.before ? 'after end' : '')
    trace.push('Rule ' + (i + 1) + ' · ' + (miss ? 'skipped (' + miss + ')' : 'matched'))
    if (!miss) return { url: rule.url, trace }
  }
  return { url, trace: [...trace, 'Default destination'] }
}
