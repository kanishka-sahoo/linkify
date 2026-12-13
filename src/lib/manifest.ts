import { parse } from 'yaml'
import { parseRules } from './routing.ts'
import { validateCode, validateUrl } from './link-domain.ts'

export function manifest(text: string, env = 'production', secrets: Record<string, string | undefined> = {}) {
  const data = parse(text, { maxAliasCount: 10 })
  if (data?.version !== 1 || !data.links || typeof data.links !== 'object' || Array.isArray(data.links))
    throw Error('Expected version 1 and a links map')
  if (Object.keys(data).some((k) => !['version', 'links'].includes(k))) throw Error('Unknown manifest property')
  validateCode(env)
  const entries = Object.entries(data.links)
  if (!entries.length || entries.length > 100) throw Error('Use 1–100 links per plan')
  const expand = (v: unknown) => {
    if (typeof v !== 'string') throw Error('A destination is required')
    return v.replace(/\$\{([A-Z][A-Z_0-9]*)\}/g, (_, key) => {
      if (!secrets[key]) throw Error('Missing variable ' + key)
      return secrets[key]!
    })
  }
  return entries.map(([id, item]) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) throw Error('Invalid entry ' + id)
    const record = item as Record<string, unknown>
    const override = (record.environments as Record<string, object> | undefined)?.[env]
    const v: Record<string, unknown> = { ...record, ...override }
    for (const k of Object.keys(v))
      if (!['url', 'code', 'rules', 'title', 'expiresAt', 'environments', 'retire'].includes(k))
        throw Error('Unknown field ' + k)
    const code = validateCode(v.code ?? id)
    const key = env + '/' + validateCode(id)
    if (v.retire !== undefined && typeof v.retire !== 'boolean') throw Error('retire must be true or false')
    if (v.title != null && (typeof v.title !== 'string' || v.title.length > 200)) throw Error('Invalid title')
    if (v.retire === true) return { key, code, retire: true as const }
    const rules = parseRules(
      Array.isArray(v.rules) ? v.rules.map((r) => ({ ...r, url: expand(r?.url) })) : (v.rules ?? []),
    )
    return {
      key,
      code,
      url: validateUrl(expand(v.url)),
      rules,
      title: v.title == null ? null : String(v.title).slice(0, 200),
      expiresAt: v.expiresAt ? new Date(String(v.expiresAt)).toISOString() : null,
      retire: false as const,
    }
  })
}
