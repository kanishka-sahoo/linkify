import { Skeleton } from './ui/skeleton'
import { Card, CardContent, CardFooter, CardHeader, CardTitle, CardDescription } from './ui/card'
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
    <Card className="mx-auto my-12 w-full max-w-md sm:my-20">
      <CardHeader className="gap-3">
        <span className="flex size-10 items-center justify-center rounded-lg border bg-muted/60 text-muted-foreground">
          <Icon aria-hidden className="size-5" />
        </span>
        <div className="flex flex-col gap-1">
          <CardTitle className="text-xl">{title}</CardTitle>
          <CardDescription className="text-pretty">{text}</CardDescription>
        </div>
      </CardHeader>
      <CardFooter className="gap-2 pt-2">
        {children}
        <Button variant={children ? 'outline' : 'default'} asChild>
          <Link to="/dashboard">Go to your links</Link>
        </Button>
      </CardFooter>
    </Card>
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
    <div role="status" className="mx-auto flex w-full max-w-6xl flex-col gap-5 py-2">
      <span className="sr-only">Loading dashboard</span>
      <div className="flex items-center justify-between">
        <Skeleton className="h-7 w-36 rounded-md" />
        <Skeleton className="h-9 w-28 rounded-md" />
      </div>
      <Skeleton className="h-14 w-full rounded-xl" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-24 rounded-xl" />
        ))}
      </div>
      <Card className="gap-0 divide-y py-0">
        {[0, 1, 2, 3].map((i) => (
          <CardContent key={i} className="flex items-center gap-4 py-4">
            <Skeleton className="size-9 rounded-lg" />
            <div className="flex flex-1 flex-col gap-2">
              <Skeleton className="h-4 w-1/4 rounded" />
              <Skeleton className="h-3 w-1/2 rounded" />
            </div>
            <Skeleton className="h-5 w-16 rounded-full" />
          </CardContent>
        ))}
      </Card>
    </div>
  )
}
