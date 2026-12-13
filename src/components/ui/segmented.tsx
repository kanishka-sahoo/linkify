import { ToggleGroup, ToggleGroupItem } from './toggle-group'
import type { ReactNode } from 'react'
import { cn } from '~/lib/utils'

/** A row of mutually exclusive buttons on a muted track, e.g. a date range or status filter. */
export function Segmented<T extends string | number>({
  value,
  options,
  onChange,
  label,
  className,
}: {
  value: T
  options: { value: T; label: ReactNode }[]
  onChange: (value: T) => void
  label: string
  className?: string
}) {
  return (
    <ToggleGroup
      type="single"
      aria-label={label}
      value={String(value)}
      spacing={0.5}
      onValueChange={(next) => {
        const option = options.find((o) => String(o.value) === next)
        if (option && next !== '') onChange(option.value)
      }}
      className={cn('segments max-w-full rounded-lg border bg-muted p-0.5', className)}
    >
      {options.map((o) => (
        <ToggleGroupItem key={o.value} value={String(o.value)} className="h-8 flex-1 px-3">
          {o.label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  )
}
