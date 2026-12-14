import { createServerFn } from '@tanstack/react-start'
import { getRequestHeaders } from '@tanstack/react-start/server'
import { db } from '~/lib/db'
import { sql } from 'drizzle-orm'
import { Link, createFileRoute, redirect } from '@tanstack/react-router'
import { ArrowRight, BarChart3, CalendarClock, LockKeyhole } from 'lucide-react'
import { getBootstrap } from '~/lib/session'
import { Button } from '~/components/ui/button'
import { Badge } from '~/components/ui/badge'
import { AuthShell, FoldPanel, hostOf } from '~/components/auth-shell'

const mappedDomain = createServerFn({ method: 'GET' }).handler(async () => {
  const host = getRequestHeaders().get('host')?.toLowerCase().split(':')[0]
  if (!host || host === new URL(process.env.APP_BASE_URL || 'http://localhost').hostname) return null
  return (
    (
      await db.execute<{ handle: string }>(
        sql`select handle from bio_pages where domain=${host} and verified and live is not null`,
      )
    ).rows[0]?.handle ?? null
  )
})
export const Route = createFileRoute('/')({
  beforeLoad: async () => {
    const handle = await mappedDomain()
    if (handle) throw redirect({ to: '/bio/$handle', params: { handle } })
    const { needsSetup, user, shortBase } = await getBootstrap()
    if (needsSetup) throw redirect({ to: '/setup' })
    return { signedIn: Boolean(user), host: hostOf(shortBase) }
  },
  component: HomePage,
})

const FEATURES = [
  {
    icon: BarChart3,
    title: 'Real-time click analytics',
    text: 'Countries, referrers, devices, and bot filtering for every link.',
  },
  {
    icon: CalendarClock,
    title: 'Lifecycle controls',
    text: 'Schedule start and expiry windows, click caps, and fallback destinations.',
  },
  {
    icon: LockKeyhole,
    title: 'Password & privacy gates',
    text: 'Require a password before redirecting or strip visitor telemetry.',
  },
]

/** What visitors see at the root of a Linkify deployment: what this is, and the way in. */
function HomePage() {
  const { signedIn, host } = Route.useRouteContext()
  return (
    <AuthShell aside={<FoldPanel host={host} />}>
      <div className="flex min-w-0 w-full max-w-lg flex-col gap-10">
        <div className="flex flex-col items-start gap-5">
          {host && (
            <Badge variant="outline" className="gap-1.5 rounded-full px-2.5 py-0.5 font-mono text-xs font-normal text-muted-foreground">
              <span className="size-1.5 rounded-full bg-emerald-500" aria-hidden />
              {host}
            </Badge>
          )}
          <h1 className="text-balance text-4xl font-semibold leading-[1.08] tracking-[-0.04em] sm:text-5xl">
            Short links on your own domain.
          </h1>
          <p className="max-w-md text-pretty text-base leading-relaxed [overflow-wrap:anywhere] text-muted-foreground">
            Turn long addresses into links your team can share, govern, and measure on {host ?? 'this domain'}.
          </p>
          <div className="pt-1 max-sm:w-full">
            <Button asChild size="lg" className="min-w-44 max-sm:w-full">
              {signedIn ? (
                <Link to="/dashboard">
                  Open dashboard
                  <ArrowRight data-icon="inline-end" />
                </Link>
              ) : (
                <Link to="/login">
                  Sign in
                  <ArrowRight data-icon="inline-end" />
                </Link>
              )}
            </Button>
          </div>
        </div>

        <ul className="flex flex-col gap-4 border-t pt-8">
          {FEATURES.map(({ icon: Icon, title, text }) => (
            <li key={title} className="flex items-start gap-3.5">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-lg border bg-card text-foreground shadow-2xs">
                <Icon aria-hidden className="size-4" />
              </span>
              <div className="flex flex-col gap-0.5">
                <span className="text-sm font-medium text-foreground">{title}</span>
                <span className="text-sm text-muted-foreground">{text}</span>
              </div>
            </li>
          ))}
        </ul>

        <FoldPanel host={host} compact className="lg:hidden" />
      </div>
    </AuthShell>
  )
}
