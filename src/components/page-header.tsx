import { Card, CardTitle, CardDescription, CardHeader, CardContent } from './ui/card'
import type { ReactNode } from 'react'
import { cn } from '~/lib/utils'

/** Title row shared by every dashboard page: heading and summary on the left, actions on the right. */
export function PageHeader({
  title,
  description,
  actions,
  className,
}: {
  title: ReactNode
  description?: ReactNode
  actions?: ReactNode
  className?: string
}) {
  return (
    <header className={cn('flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between', className)}>
      <div className="flex min-w-0 flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-[1.65rem]">{title}</h1>
        {description && <p className="text-sm text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  )
}

/** One cell of a joined stat strip; place several inside a `StatGrid`. */
export function Stat({
  label,
  value,
  hint,
  icon,
  children,
  className,
}: {
  label: ReactNode
  value: number | string
  hint?: ReactNode
  icon?: ReactNode
  children?: ReactNode
  className?: string
}) {
  return (
    <div className={cn('flex flex-col justify-between gap-2 bg-card p-4 sm:px-5 sm:py-4', className)}>
      <div className="flex items-center justify-between gap-2 text-xs font-medium text-muted-foreground">
        <span>{label}</span>
        {icon}
      </div>
      <div className="flex items-end justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          <div className="text-2xl font-semibold tracking-tight tabular-nums text-foreground">
            {typeof value === 'number' ? value.toLocaleString('en-US') : value}
          </div>
          {hint && <div className="text-xs text-muted-foreground">{hint}</div>}
        </div>
        {children}
      </div>
    </div>
  )
}

export function StatGrid({ label, className, children }: { label: string; className?: string; children: ReactNode }) {
  return (
    <section
      aria-label={label}
      className={cn(
        'grid grid-cols-2 gap-px overflow-hidden rounded-xl border bg-border shadow-2xs lg:grid-cols-4',
        className,
      )}
    >
      {children}
    </section>
  )
}

/** Bordered surface with an optional title bar; the building block for dashboard panels. */
export function Panel({
  title,
  description,
  actions,
  className,
  bodyClassName,
  children,
}: {
  title?: ReactNode
  description?: ReactNode
  actions?: ReactNode
  className?: string
  bodyClassName?: string
  children: ReactNode
}) {
  return (
    <Card className={cn('gap-0 py-0', className)}>
      {(title || actions) && (
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 border-b px-5 py-4">
          <div className="flex min-w-0 flex-col gap-0.5">
            {title && (
              <CardTitle className="text-sm font-semibold tracking-tight">
                <h2>{title}</h2>
              </CardTitle>
            )}
            {description && <CardDescription className="text-xs">{description}</CardDescription>}
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </CardHeader>
      )}
      <CardContent className={cn('p-5', bodyClassName)}>{children}</CardContent>
    </Card>
  )
}
