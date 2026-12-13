import { useEffect, useRef, useState } from 'react'
import type { compareDays } from '~/lib/click-stats'

const shortDate = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
const fullDate = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })
const axisNumber = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 })

type Series = ReturnType<typeof compareDays>
type Metric = 'count' | 'previous'

/** One shared UTC time scale. Native range input supplies keyboard and screen-reader navigation. */
export function TrafficChart({
  series,
  compare,
  changedDays = [],
}: {
  series: Series
  compare: boolean
  changedDays?: string[]
}) {
  const [cursor, setCursor] = useState<number | null>(null)
  const slider = useRef<HTMLInputElement>(null)
  useEffect(() => {
    function dismiss(event: PointerEvent) {
      if (event.target !== slider.current) setCursor(null)
    }
    document.addEventListener('pointerdown', dismiss)
    return () => document.removeEventListener('pointerdown', dismiss)
  }, [])
  const last = series.length - 1
  const peak = Math.max(1, ...series.map((p) => Math.max(p.count, compare ? p.previous : 0)))
  // Choose round integer ticks and avoid a mostly empty plot for low counts.
  const scale = 10 ** Math.floor(Math.log10(peak / 4))
  const step = Math.max(1, Math.ceil(([1, 2, 2.5, 5, 10].find((n) => n * scale >= peak / 4) ?? 10) * scale))
  const intervals = Math.ceil(peak / step)
  const x = (index: number) => (index / Math.max(1, last)) * 100
  const y = (value: number) => 100 - (value / (intervals * step)) * 100
  const points = (key: Metric) => series.map((p, i) => `${x(i)},${y(p[key])}`).join(' ')
  const clicks = points('count')
  const index = Math.min(cursor ?? last, last)
  const current = series[index]
  if (!current) return null
  const summary =
    `${fullDate.format(new Date(current.day))}, ${current.count} clicks, ${current.unique} unique visitors` +
    (changedDays.includes(current.day) ? ', link updated' : '') +
    (compare ? `, ${current.previous} clicks on ${fullDate.format(new Date(current.previousDay))}` : '')
  return (
    <div className="@container py-3 pr-4 pl-11 text-xs text-muted-foreground">
      <div
        className="relative mb-6 h-48 group/plot sm:h-56"
        onPointerLeave={(e) => {
          if (e.pointerType === 'mouse') setCursor(null)
        }}
      >
        {Array.from({ length: intervals + 1 }, (_, tick) => (
          <div
            key={tick}
            className="absolute inset-x-0 border-t border-dashed"
            style={{ bottom: (tick / intervals) * 100 + '%' }}
          >
            <span className="absolute right-full -translate-y-1/2 pr-3 tabular-nums">
              {axisNumber.format(tick * step)}
            </span>
          </div>
        ))}
        {series.map(
          (point, i) =>
            changedDays.includes(point.day) && (
              <span
                key={point.day}
                aria-hidden
                className="absolute inset-y-0 border-l border-dashed border-amber-500"
                style={{ left: x(i) + '%' }}
              />
            ),
        )}
        <svg
          aria-hidden
          className="absolute inset-0 size-full overflow-visible"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          fill="none"
          strokeLinejoin="round"
        >
          <polygon points={`0,100 ${clicks} 100,100`} fill="var(--brand-ink)" opacity=".055" />
          {compare && (
            <polyline
              vectorEffect="non-scaling-stroke"
              stroke="var(--muted-foreground)"
              strokeDasharray="5 5"
              opacity=".75"
              strokeWidth="1.15"
              points={points('previous')}
            />
          )}
          <polyline vectorEffect="non-scaling-stroke" stroke="var(--brand-ink)" strokeWidth="2" points={clicks} />
        </svg>
        {[2, 6].map((divisions) => (
          <div
            key={divisions}
            aria-hidden
            className={divisions === 2 ? '@min-[32rem]:hidden' : 'hidden @min-[32rem]:block'}
          >
            {Array.from({ length: divisions + 1 }, (_, i) => {
              const tick = Math.round((i * last) / divisions)
              return (
                <span
                  key={i}
                  style={{ left: (100 * i) / divisions + '%' }}
                  className="absolute top-full mt-2.5 -translate-x-1/2 whitespace-nowrap"
                >
                  {shortDate.format(new Date(series[tick].day))}
                </span>
              )
            })}
          </div>
        ))}
        <input
          type="range"
          min={0}
          max={last}
          value={index}
          aria-label="Daily traffic"
          aria-valuetext={summary}
          className="absolute inset-0 size-full cursor-crosshair touch-pan-y opacity-0"
          onChange={(e) => setCursor(Number(e.target.value))}
          onFocus={() => setCursor(index)}
          onBlur={() => setCursor(null)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') e.currentTarget.blur()
          }}
          ref={slider}
          onPointerDown={(e) => {
            if (e.pointerType === 'touch') {
              e.currentTarget.focus({ preventScroll: true })
              const rect = e.currentTarget.getBoundingClientRect()
              setCursor(Math.round(((e.clientX - rect.left) / rect.width) * last))
            }
          }}
          onPointerCancel={() => setCursor(null)}
          onPointerMove={(e) => {
            const rect = e.currentTarget.getBoundingClientRect()
            setCursor(Math.max(0, Math.min(last, Math.round(((e.clientX - rect.left) / rect.width) * last))))
          }}
        />
        {cursor !== null && (
          <>
            <span
              className="pointer-events-none absolute inset-y-0 border-l border-brand-ink/60"
              style={{ left: x(index) + '%' }}
            >
              <span
                className="absolute size-3 -translate-1/2 rounded-full border-2 border-card bg-brand-ink group-has-[:focus-visible]/plot:ring-2 group-has-[:focus-visible]/plot:ring-primary"
                style={{ top: y(current.count) + '%' }}
              />
            </span>
            <div
              aria-hidden
              className="pointer-events-none absolute z-10 grid w-44 gap-1 rounded-lg border bg-popover p-2 sm:p-3 text-popover-foreground shadow-md"
              style={{
                left: `clamp(0px, ${x(index)}% ${index > last / 2 ? '- 12rem' : '+ 1rem'}, 100% - 11rem)`,
                ...(y(current.count) < 50 ? { bottom: 0 } : { top: 0 }),
              }}
            >
              {changedDays.includes(current.day) && <span>Link updated</span>}
              <b>{fullDate.format(new Date(current.day))}</b>
              <span className="flex items-center gap-2">
                <i className="size-2 rounded-full bg-brand-ink" />
                {current.count.toLocaleString('en-US')} clicks
              </span>
              <span>{current.unique.toLocaleString('en-US')} unique visitors</span>
              {compare && (
                <span className="flex items-center gap-1 border-t pt-1">
                  <i className="w-3 border-t border-dashed" />
                  {shortDate.format(new Date(current.previousDay))} — {current.previous.toLocaleString('en-US')} clicks
                </span>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  )
}
