import { createServerFn } from '@tanstack/react-start'
import { getRequestHeaders } from '@tanstack/react-start/server'
import { db } from '~/lib/db'
import { sql } from 'drizzle-orm'
import { Link, createFileRoute, redirect } from '@tanstack/react-router'
import { BarChart3, CalendarClock, LockKeyhole } from 'lucide-react'
import { getBootstrap } from '~/lib/session'
import { Button } from '~/components/ui/button'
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
    title: 'See where clicks come from',
    text: 'Countries, referrers, devices, and bots for every link.',
  },
  {
    icon: CalendarClock,
    title: 'Decide when links work',
    text: 'Start and expiry times, click limits, and a fallback address.',
  },
  { icon: LockKeyhole, title: 'Password-protect links', text: 'Ask visitors for a password before they continue.' },
]

/** What visitors see at the root of a Linkify deployment: what this is, and the way in. */
function HomePage() {
  const { signedIn, host } = Route.useRouteContext()
  return (
    <AuthShell aside={<FoldPanel host={host} />}>
      <div className="grid w-full max-w-md gap-10">
        <div className="grid gap-5">
          <h1 className="text-balance text-4xl font-semibold leading-[1.1] tracking-tight sm:text-5xl">
            Short links on {host ?? 'this domain'}
          </h1>
          <p className="max-w-sm text-pretty text-lg text-muted-foreground">
            A link shortener for teams who want links on their own domain, not someone else’s.
          </p>
          <div>
            <Button asChild size="lg" className="h-11 min-w-40 px-6 text-base max-sm:w-full">
              {signedIn ? <Link to="/dashboard">Open your links</Link> : <Link to="/login">Sign in</Link>}
            </Button>
          </div>
        </div>
        <ul className="grid gap-5">
          {FEATURES.map(({ icon: Icon, title, text }) => (
            <li key={title} className="grid grid-cols-[1.25rem_1fr] gap-x-3 gap-y-0.5">
              <Icon aria-hidden className="mt-0.5 size-[18px] text-primary" />
              <span className="font-medium">{title}</span>
              <span className="col-start-2 text-sm text-muted-foreground">{text}</span>
            </li>
          ))}
        </ul>
        <FoldPanel host={host} compact className="lg:hidden" />
      </div>
    </AuthShell>
  )
}
