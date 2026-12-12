import dots from '~/lib/world-dots.json'
import type { NamedCount } from '~/lib/click-stats'

export function TrafficMap({ rows, highlight }: { rows: NamedCount[]; highlight?: string }) {
  const values = new Map(rows.map((row) => [row.name?.toUpperCase(), row.count]))
  const max = Math.max(1, ...values.values())
  if (!Object.keys(dots).some((code) => values.has(code))) return null
  return (
    <figure>
      <svg
        viewBox="-8 -8 1026 686"
        aria-hidden
        className="mx-auto max-h-72 w-full"
        strokeWidth="6.5"
        strokeLinecap="round"
        fill="none"
      >
        {Object.entries(dots).map(([code, d]) => {
          const n = values.get(code) ?? 0
          return (
            <path
              key={code}
              d={d}
              stroke={n ? 'var(--primary)' : 'var(--border)'}
              strokeWidth={n && d.length < 200 ? 11 : undefined}
              opacity={n && highlight ? (highlight === code ? 1 : .2) : n ? .45 + .55 * Math.sqrt(n / max) : 1}
            />
          )
        })}
      </svg>
      <figcaption className="text-center text-[11px] text-muted-foreground">
        Adapted from <a target="_blank" rel="noreferrer" className="hover:underline" href="https://mapsvg.com/maps/world">MapSVG</a>
        {' '}(<a target="_blank" rel="noreferrer" className="hover:underline" href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>)
      </figcaption>
    </figure>
  )
}
