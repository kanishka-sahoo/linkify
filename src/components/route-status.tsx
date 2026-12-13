import { Skeleton } from './ui/skeleton'
import { Link, useRouter, type ErrorComponentProps } from '@tanstack/react-router'
import { AlertTriangle, SearchX } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { Button } from '~/components/ui/button'

function StatusPanel({
  icon: Icon,
  title,
  text,
  children,
}: {
  icon: LucideIcon
  title: string
  text: string
  children?: ReactNode
}) {
  return (
    <div className="mx-auto my-10 grid w-full max-w-md gap-3 rounded-2xl border bg-card p-8 sm:my-16">
      <Icon aria-hidden className="size-6 text-muted-foreground" />
      <h1 className="text-3xl font-semibold tracking-tight">{title}</h1>
      <p className="text-pretty text-muted-foreground">{text}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {children}
        <Button variant={children ? 'outline' : 'default'} asChild>
          <Link to="/dashboard">Go to your links</Link>
        </Button>
      </div>
    </div>
  )
}

export function NotFound({
  title = 'This page doesn’t exist',
  text = 'Check the address, or go back to your links.',
}: {
  title?: string
  text?: string
}) {
  return <StatusPanel icon={SearchX} title={title} text={text} />
}

export function RouteError({ reset }: ErrorComponentProps) {
  const router = useRouter()
  return (
    <StatusPanel
      icon={AlertTriangle}
      title="This page didn’t load"
      text="The server didn’t respond in time or returned an error. Try again in a moment."
    >
      <Button
        onClick={() => {
          reset()
          router.invalidate()
        }}
      >
        Try again
      </Button>
    </StatusPanel>
  )
}

export function DashboardSkeleton() {
  return (
    <div role="status" className="mx-auto grid max-w-6xl gap-5 p-6">
      <span className="sr-only">Loading dashboard</span>
      <Skeleton className="h-8 w-40 rounded" />
      <Skeleton className="h-16 rounded-xl" />
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="flex items-center gap-4 border-b pb-4">
          <Skeleton className="size-10 rounded-lg" />
          <div className="grid flex-1 gap-2">
            <Skeleton className="h-4 w-1/4 rounded" />
            <Skeleton className="h-3 w-1/2 rounded" />
          </div>
        </div>
      ))}
    </div>
  )
}
