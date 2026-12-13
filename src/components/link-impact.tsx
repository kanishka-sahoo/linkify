import { useEffect, useState } from 'react'
export async function dependencies(ids: string[], org = '') {
  const r = await fetch('/api/tools', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ action: 'impact', ids, org }),
  })
  if (!r.ok) throw Error('Coverage unavailable')
  const items: { code: string; refs: string }[] = await r.json()
  return items
    .filter((i) => i.refs)
    .map((i) => '/' + i.code + ' · ' + i.refs)
    .join('\n')
}
export function LinkImpact({ ids, org = '' }: { ids: string[]; org?: string }) {
  const key = JSON.stringify(ids)
  const [summary, set] = useState('')
  useEffect(() => {
    let active = true
    dependencies(JSON.parse(key), org)
      .then((v) => {
        if (active) set(v)
      })
      .catch(() => {
        if (active) set('Coverage unavailable')
      })
    return () => {
      active = false
    }
  }, [key, org])
  return (
    <details className="max-h-32 overflow-auto text-sm text-muted-foreground">
      <summary className="cursor-pointer font-medium text-foreground">
        What uses this link? {summary && '· Review'}
      </summary>
      <p className="whitespace-pre-line break-words">{summary || 'No visible references loaded.'}</p>
      <p>
        Changes affect managed destinations immediately. Check external and printed copies separately. Repoint them
        before deletion. A deleted link cannot be restored here.
      </p>
    </details>
  )
}
