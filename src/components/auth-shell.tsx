import { Link } from '@tanstack/react-router'
import { FOLD_PATH } from '~/lib/brand'
import type { ReactNode } from 'react'
import { ThemeToggle } from '~/components/theme-toggle'
import { cn } from '~/lib/utils'

export function BrandMark({ className = 'size-8' }: { className?: string }) {
  return (
    <span className={`grid shrink-0 place-items-center rounded-lg bg-[#304ccc] text-white shadow-sm ${className}`}>
      <svg aria-hidden viewBox="0 0 24 24" className="size-[80%]" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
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
    <div className={cn('min-h-dvh', aside ? 'bg-background lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]' : 'bg-muted dark:bg-background')}>
      <div className="flex min-h-dvh flex-col">
        <header className="flex h-16 items-center justify-between px-5 sm:px-10">
          <Link to="/" className="flex items-center gap-2 rounded-md font-semibold tracking-tight">
            <BrandMark className="size-7" />
            Linkify
          </Link>
          <ThemeToggle />
        </header>
        <main
          className={cn(
            'flex flex-1 px-5 pb-16 pt-6 sm:px-10',
            aside ? 'items-start pt-10 sm:items-center sm:pt-6 lg:justify-center' : 'items-start justify-center pt-10 sm:items-center sm:pt-6',
          )}
        >
          {children}
        </main>
      </div>
      {aside && <div className="hidden p-3 lg:block">{aside}</div>}
    </div>
  )
}

/** Title, one line of context, then the form. No card: the page itself is the surface. */
export function AuthCard({ title, description, children, footer, boxed }: {
  /** Sit on a card, for pages without the side panel. */
  boxed?: boolean
  title: ReactNode
  description: ReactNode
  children: ReactNode
  footer?: ReactNode
}) {
  return (
    <div className={cn('w-full', boxed ? 'max-w-md rounded-2xl border bg-card p-6 sm:p-8' : 'max-w-sm')}>
      <div className="mb-8 grid gap-2">
        <h1 className="text-balance text-[clamp(1.75rem,2.4vw,2.25rem)] font-semibold leading-tight tracking-tight">{title}</h1>
        <p className="text-pretty text-muted-foreground">{description}</p>
      </div>
      {children}
      {footer && <div className="mt-8 border-t pt-4 text-sm text-muted-foreground">{footer}</div>}
    </div>
  )
}

/** The brand fold, drawn once on load: across, back, and down onto the short link below it. One shape everywhere. */
function FoldArrow({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 400 150"
      preserveAspectRatio="xMinYMid meet"
      className={cn('fold-draw -my-1 w-full shrink-0 text-white/75', className)}
      fill="none"
      stroke="currentColor"
      strokeWidth="4"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path pathLength={1} d="M8 6H300a50 50 0 0 1 0 100H44a32 32 0 0 0-32 32v6m-12-12 12 12 12-12" />
    </svg>
  )
}

const LONG_URL = 'https://example.com/blog/2026/spring-launch-announcement?utm_source=newsletter&utm_medium=email&utm_campaign=launch'

/**
 * The product in one picture: a long address folds down into a short link on
 * this deployment's own host. The fold draws once on load.
 */
export function FoldPanel({ host, compact = false, className }: { host: string | null; compact?: boolean; className?: string }) {
  const domain = host ?? 'your-domain.com'
  return (
    <figure
      aria-label={`A long web address shortened to ${domain}/launch`}
      className={cn(
        'flex h-full flex-col justify-center gap-3 overflow-hidden rounded-[1.75rem] bg-[#304ccc] text-white dark:bg-[#233580]',
        compact ? 'gap-5 p-6' : 'min-h-[22rem] p-8 sm:p-12',
        className,
      )}
    >
      <p aria-hidden className={cn('max-w-md break-words font-mono leading-relaxed text-white/85', compact ? 'text-[13px]' : 'text-[15px]')}>
        {LONG_URL.split(/(?<=\/)|(?=[?&])/).map((part, i) => <span key={i}>{i > 0 && <wbr />}{part}</span>)}
      </p>
      <FoldArrow className={compact ? 'h-24' : 'h-[clamp(8rem,26vh,15rem)]'} />
      <figcaption className="fold-land grid gap-2">
        <span className={cn('break-words font-semibold leading-none tracking-tight', compact ? 'text-[clamp(1.25rem,6vw,1.75rem)]' : 'text-4xl sm:text-5xl')}>
          {domain}<wbr />/launch
        </span>
      </figcaption>
    </figure>
  )
}

const SIGN_IN_EXAMPLE = { long: 'docs.google.com/document/d/1Xr9kQ2v/edit?usp=sharing', slug: 'q3-plan' }

/** Sign-in aside: a different example from the landing page, folding down to this host. */
export function SignInPanel({ host }: { host: string | null }) {
  const domain = host ?? 'your-domain.com'
  const lead = SIGN_IN_EXAMPLE
  return (
    <section
      aria-label="Example short links"
      className="flex h-full flex-col justify-center gap-10 rounded-[1.75rem] bg-[#304ccc] p-8 text-white sm:p-12 dark:bg-[#233580]"
    >
      <div className="grid gap-3">
        <p className="break-words font-mono text-sm text-white/85">{lead.long}</p>
        <FoldArrow className="h-[clamp(7rem,18vh,10rem)]" />
        <p className="fold-land break-words text-[1.75rem] font-semibold leading-tight tracking-tight">{domain}<wbr />/{lead.slug}</p>
      </div>
    </section>
  )
}

/** Setup aside: the one deployment fact that matters before the first link is shared. */
export function HostPanel({ host }: { host: string | null }) {
  return (
    <section
      aria-label="Your short link domain"
      className="flex h-full flex-col justify-center gap-6 rounded-[1.75rem] bg-[#304ccc] p-8 text-white sm:p-12 dark:bg-[#233580]"
    >
      <p className="text-white/80">Every link you make will start with your domain</p>
      <p aria-hidden className="max-w-md break-words font-mono text-[15px] leading-relaxed text-white/85">
        notion.so/<wbr />studio/<wbr />Team-handbook-8f2c41aa09
      </p>
      <FoldArrow className="h-[clamp(8rem,26vh,15rem)]" />
      <p className="break-words text-[clamp(2rem,3.2vw,3rem)] font-semibold leading-none tracking-tight">
        <span className="whitespace-nowrap">{host ?? 'your-domain.com'}<span>/handbook</span></span>
      </p>
    </section>
  )
}
