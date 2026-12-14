import { useState } from 'react'
import { Globe2, Link2, RotateCw } from 'lucide-react'
import { Button } from './ui/button'
import { Link } from '@tanstack/react-router'
import { FOLD_PATH } from '~/lib/brand'
import type { ReactNode } from 'react'
import { ThemeToggle } from '~/components/theme-toggle'
import { cn } from '~/lib/utils'

export function BrandMark({ className = 'size-8' }: { className?: string }) {
  return (
    <span
      className={cn(
        'grid shrink-0 place-items-center rounded-lg bg-foreground text-background shadow-2xs ring-1 ring-inset ring-white/10',
        className,
      )}
    >
      <svg
        aria-hidden
        viewBox="0 0 24 24"
        className="size-[72%]"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d={FOLD_PATH} />
      </svg>
    </span>
  )
}

/** "links.example.com" from the configured base URL. */
export function hostOf(base: string | undefined) {
  if (!base) return null
  try {
    return new URL(base).host
  } catch {
    return null
  }
}

/**
 * Frame for the signed-out pages. With `aside`, the form sits in a left column
 * and the aside fills the right half on large screens; without one, the
 * content is centered.
 */
export function AuthShell({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div
      className={cn(
        'min-h-dvh',
        aside ? 'bg-background lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.08fr)]' : 'bg-background',
      )}
    >
      <div className="flex min-h-dvh min-w-0 flex-col">
        <header className="flex h-16 items-center justify-between px-5 sm:px-8">
          <Link to="/" className="flex items-center gap-2.5 rounded-md text-base font-semibold tracking-tight">
            <BrandMark className="size-7" />
            <span>Linkify</span>
          </Link>
          <div className={aside ? 'lg:fixed lg:right-8 lg:top-6 lg:z-10' : undefined}>
            <div className={cn(aside && 'lg:rounded-lg lg:border lg:border-white/10 lg:bg-black/40 lg:text-white lg:backdrop-blur-md')}>
              <ThemeToggle />
            </div>
          </div>
        </header>
        <main
          className={cn(
            'flex flex-1 px-5 pb-16 pt-6 sm:px-10',
            aside ? 'items-center justify-center' : 'items-start justify-center pt-10 sm:items-center sm:pt-6',
          )}
        >
          {children}
        </main>
      </div>
      {aside && <div className="hidden min-w-0 p-3 lg:block">{aside}</div>}
    </div>
  )
}

/** Title, one line of context, then the form. */
export function AuthCard({
  title,
  description,
  children,
  footer,
  boxed,
}: {
  /** Sit on a card, for pages without the side panel. */
  boxed?: boolean
  title: ReactNode
  description: ReactNode
  children: ReactNode
  footer?: ReactNode
}) {
  return (
    <div
      className={cn(
        'min-w-0 w-full [overflow-wrap:anywhere]',
        boxed ? 'max-w-md rounded-xl border bg-card p-6 shadow-2xs sm:p-8' : 'max-w-sm',
      )}
    >
      <div className="mb-7 flex flex-col gap-1.5">
        <h1 className="text-balance text-2xl font-semibold tracking-tight sm:text-[1.75rem]">{title}</h1>
        <p className="text-sm text-pretty text-muted-foreground">{description}</p>
      </div>
      {children}
      {footer && <div className="mt-7 border-t pt-4 text-xs text-muted-foreground">{footer}</div>}
    </div>
  )
}

const examples = [
  ['example.com/blog/spring-collection?utm_source=newsletter&utm_campaign=launch', 'launch'],
  ['docs.google.com/document/d/1Xr9kQ2v/edit?usp=sharing', 'q3-plan'],
  ['notion.so/studio/Team-handbook-8f2c41aa09', 'handbook'],
] as const

/** Nested strokes follow the two turns of the mark, converging at the destination. */
function FoldTrace() {
  return (
    <svg aria-hidden className="fold-draw w-full" viewBox="0 0 480 216" fill="none" strokeLinecap="round">
      {Array.from({ length: 17 }, (_, i) => {
        const d = (i - 8) * 3
        return (
          <path
            key={i}
            pathLength={1}
            style={{ animationDelay: i * 18 + 'ms' }}
            stroke={i === 8 ? '#ffffff' : 'currentColor'}
            strokeOpacity={i === 8 ? 0.95 : 0.35}
            strokeWidth={i === 8 ? 2.6 : 1.2}
            d={`M30 15 C120 15 200 ${15 + d / 2} 373 ${15 + d / 2}
                C${448 + d} ${15 + d / 2} ${448 + d} ${104 - d} 373 ${104 - d}
                H106 C${31 - d} ${104 - d} ${31 - d} ${193 + d / 2} 106 ${193 + d / 2}
                S310 193 448 193`}
          />
        )
      })}
      <circle cx="30" cy="15" r="5" fill="#ffffff" />
      <path className="fold-land" d="m435 180 13 13-13 13" stroke="#ffffff" strokeWidth="3.5" strokeLinejoin="round" />
    </svg>
  )
}

export function FoldPanel({
  host,
  compact,
  className,
  initial = 0,
}: {
  host: string | null
  compact?: boolean
  className?: string
  initial?: number
}) {
  const [index, setIndex] = useState(initial)
  const [url, slug] = examples[index]
  return (
    <figure
      className={cn(
        'fold-panel relative flex h-full flex-col items-center justify-center overflow-hidden border border-white/10 text-white',
        compact ? 'rounded-xl p-5' : 'rounded-2xl p-[9%]',
        className,
      )}
      aria-label="Example of a shortened link"
    >
      <div className="relative flex w-full max-w-lg flex-col gap-4">
        <div key={index} className="flex min-w-0 flex-col gap-4">
          <div className="flex items-start gap-3 rounded-xl border border-white/10 bg-white/[0.04] p-4 backdrop-blur-sm">
            <Globe2 aria-hidden className="mt-0.5 size-4 shrink-0 text-white/50" />
            <span className="min-h-[2.5lh] font-mono text-xs leading-relaxed text-white/75 [overflow-wrap:anywhere] sm:text-sm">
              {url}
            </span>
          </div>
          <FoldTrace />
          <figcaption
            aria-live="polite"
            className="fold-land flex items-center justify-between gap-3 rounded-xl border border-white/15 bg-white/[0.08] p-4 text-white shadow-2xl backdrop-blur-md sm:p-5"
          >
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-white text-black">
                <Link2 aria-hidden className="size-4 -rotate-45" />
              </span>
              <span className="font-mono text-base font-medium tracking-tight [overflow-wrap:anywhere] sm:text-xl">
                <span className="text-white/60">{host ?? 'your-domain.com'}/</span>
                <span className="text-white">{slug}</span>
              </span>
            </div>
            <span className="hidden shrink-0 items-center gap-1.5 rounded-full border border-emerald-400/25 bg-emerald-400/10 px-2.5 py-0.5 text-[11px] font-medium text-emerald-300 sm:inline-flex">
              <span className="size-1.5 rounded-full bg-emerald-400" aria-hidden />
              Live
            </span>
          </figcaption>
        </div>
        <div className="flex justify-end">
          <Button
            type="button"
            size="sm"
            className="example-button text-white/70 hover:text-white"
            variant="ghost"
            onClick={() => setIndex((index + 1) % examples.length)}
          >
            <RotateCw data-icon="inline-start" /> Next example
          </Button>
        </div>
      </div>
    </figure>
  )
}

export function SignInPanel({ host }: { host: string | null }) {
  return <FoldPanel host={host} initial={1} />
}
export function HostPanel({ host }: { host: string | null }) {
  return <FoldPanel host={host} initial={2} />
}
