import { sql } from 'drizzle-orm'
import { verify } from 'node:crypto'
import { manifest } from './toolkit'
export function packages() {
  const key = process.env.LINKIFY_CATALOG_KEY?.replaceAll('\\n', '\n')
  if (!key) return []
  try {
    const list = JSON.parse(process.env.LINKIFY_CATALOG || '[]')
    if (!Array.isArray(list)) return []
    return list.slice(0, 100).flatMap((entry) => {
      try {
        if (
          typeof entry.payload !== 'string' ||
          entry.payload.length > 16000 ||
          !verify(null, Buffer.from(entry.payload), key, Buffer.from(entry.signature, 'base64'))
        )
          return []
        const { publisher, design, release, abuse } = JSON.parse(entry.payload)
        if (
          typeof publisher !== 'string' ||
          typeof release !== 'string' ||
          typeof abuse !== 'string' ||
          !abuse.startsWith('https://')
        )
          return []
        return [{ publisher, release, abuse, design: manifest(design), signature: entry.signature as string }]
      } catch {
        return []
      }
    })
  } catch {
    return []
  }
}

export function availableDesign() {
  const signatures = packages().map((p) => p.signature)
  return sql`(config->>'signature' is null or config->>'signature' in (select jsonb_array_elements_text(${JSON.stringify(signatures)}::jsonb)))`
}
