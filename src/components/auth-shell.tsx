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
    <span className={`grid shrink-0 place-items-center rounded-lg bg-brand text-white shadow-sm ${className}`}>
      <svg
        aria-hidden
        viewBox="0 0 24 24"
        className="size-[80%]"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.6"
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
        aside ? 'bg-background lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]' : 'bg-muted dark:bg-background',
      )}
    >
      <div className="flex min-h-dvh min-w-0 flex-col">
        <header className="flex h-20 items-center justify-between px-5 sm:px-10">
          <Link to="/" className="flex items-center gap-2 rounded-md text-xl font-bold tracking-tight">
            <BrandMark className="size-8" />
            Linkify
          </Link>
          <div className={aside ? 'lg:absolute lg:right-10 lg:top-10 lg:z-10 lg:rounded-lg lg:bg-card' : undefined}>
            <ThemeToggle />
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
      {aside && <div className="hidden min-w-0 p-4 lg:block">{aside}</div>}
    </div>
  )
}

/** Title, one line of context, then the form. No card: the page itself is the surface. */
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
        boxed ? 'max-w-md rounded-2xl border bg-card p-6 sm:p-8' : 'max-w-sm',
      )}
    >
      <div className="mb-8 grid gap-2">
        <h1 className="text-balance text-[clamp(1.75rem,2.4vw,2.25rem)] font-semibold leading-tight tracking-tight">
          {title}
        </h1>
        <p className="text-pretty text-muted-foreground">{description}</p>
      </div>
      {children}
      {footer && <div className="mt-8 border-t pt-4 text-sm text-muted-foreground">{footer}</div>}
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
            stroke={i === 8 ? 'white' : 'currentColor'}
            strokeWidth={i === 8 ? 3 : 1.4}
            d={`M30 15 C120 15 200 ${15 + d / 2} 373 ${15 + d / 2}
                C${448 + d} ${15 + d / 2} ${448 + d} ${104 - d} 373 ${104 - d}
                H106 C${31 - d} ${104 - d} ${31 - d} ${193 + d / 2} 106 ${193 + d / 2}
                S310 193 448 193`}
          />
        )
      })}
      <circle cx="30" cy="15" r="6" fill="white" />
      <path className="fold-land" d="m435 180 13 13-13 13" stroke="white" strokeWidth="4" strokeLinejoin="round" />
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
        'fold-panel relative flex h-full flex-col items-center justify-center overflow-hidden text-white',
        compact ? 'rounded-xl p-5' : 'rounded-3xl p-[9%]',
        className,
      )}
      aria-label="Example of a shortened link"
    >
      <div className="relative grid w-full max-w-xl gap-4">
        <div key={index} className="grid min-w-0 gap-4">
          <div className="flex items-start gap-3 rounded-xl border border-white/25 bg-white/10 p-4">
            <Globe2 aria-hidden className="mt-0.5 size-5 shrink-0" />
            <span className="min-h-[3lh] font-mono text-sm leading-relaxed [overflow-wrap:anywhere]">{url}</span>
          </div>
          <FoldTrace />
          <figcaption
            aria-live="polite"
            className="fold-land flex items-center gap-3 rounded-xl bg-white p-4 text-brand shadow-xl sm:p-5"
          >
            <Link2 aria-hidden className="size-7 shrink-0 -rotate-45" />
            <span className="text-[clamp(1rem,2vw,2rem)] font-semibold tracking-tight [overflow-wrap:anywhere]">
              {host ?? 'your-domain.com'}/{slug}
            </span>
          </figcaption>
        </div>
        <Button
          type="button"
          className="example-button justify-self-end"
          variant="ghost"
          onClick={() => setIndex((index + 1) % examples.length)}
        >
          <RotateCw data-icon="inline-start" /> Next example
        </Button>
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
