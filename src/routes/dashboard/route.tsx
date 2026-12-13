import { DashboardSkeleton } from '~/components/route-status'
import { Link, Outlet, createFileRoute, redirect, useRouter, useRouterState } from '@tanstack/react-router'
import {
  Building2,
  Check,
  LayoutGrid,
  Eye,
  Link2,
  LogOut,
  Settings,
  Shield,
  ChevronsUpDown,
  Plus,
  UserRound,
} from 'lucide-react'

import { getBootstrap } from '~/lib/session'
import { authClient } from '~/lib/auth-client'
import { ThemeToggle } from '~/components/theme-toggle'
import { BrandMark } from '~/components/auth-shell'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '~/components/ui/dropdown-menu'

export const Route = createFileRoute('/dashboard')({
  beforeLoad: async ({ location }) => {
    const { needsSetup, user, shortBase, spaces } = await getBootstrap()
    if (needsSetup) throw redirect({ to: '/setup' })
    if (!user) throw redirect({ to: '/login' })
    if (
      location.pathname !== '/dashboard/settings' &&
      (user.mustChangePassword || (user.role === 'admin' && !user.twoFactorEnabled))
    ) {
      throw redirect({ to: '/dashboard/settings' })
    }
    return { user, shortBase, spaces }
  },
  component: DashboardLayout,
  pendingComponent: DashboardSkeleton,
  pendingMs: 200,
})

const ROLE_LABELS: Record<string, string> = { admin: 'Administrator', user: 'Member', guest: 'Guest, read-only' }

function DashboardLayout() {
  const router = useRouter()
  const { user, spaces } = Route.useRouteContext()
  const loc = useRouterState({ select: (s) => s.location })
  const params = new URLSearchParams(loc.searchStr)
  const active = ['/dashboard/workspaces', '/dashboard/bio', '/dashboard/tools'].includes(loc.pathname)
    ? spaces.find((w) => w.id === params.get('org'))
    : undefined
  const org = encodeURIComponent(active?.id ?? '')
  const home = active ? '/dashboard/workspaces?org=' + org : '/dashboard'
  const inWorkspace = loc.pathname === '/dashboard/workspaces'
  const inTools =
    ['/dashboard/bio', '/dashboard/tools'].includes(loc.pathname) ||
    (inWorkspace && (params.has('studio') || ['Operations', 'Features'].includes(params.get('view') ?? '')))
  const inLinks =
    loc.pathname === '/dashboard' ||
    loc.pathname.startsWith('/dashboard/links/') ||
    (inWorkspace && !inTools && !params.has('setup'))
  const isGuest = user.role === 'guest'
  // Until a forced password change or 2FA enrollment is done, Settings is the only page that opens.
  const onboarding = Boolean(user.mustChangePassword || (user.role === 'admin' && !user.twoFactorEnabled))

  async function onSignOut() {
    await authClient.signOut()
    router.navigate({ to: '/login' })
  }

  return (
    <div className="min-h-screen bg-muted dark:bg-background">
      <header className="sticky top-0 z-40 border-b bg-background/85 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-1 px-2 min-[380px]:px-4 sm:gap-3 sm:px-6">
          <a
            href={home}
            aria-label="Linkify home"
            className={
              'shrink-0 items-center gap-2 rounded-md font-semibold tracking-tight ' +
              (isGuest || onboarding ? 'flex' : 'hidden min-[380px]:flex')
            }
          >
            <BrandMark className="size-7" />
            <span className="hidden sm:inline">Linkify</span>
          </a>

          {!onboarding && !isGuest && (
            <DropdownMenu>
              <DropdownMenuTrigger
                aria-label="Switch workspace"
                title={active?.name ?? 'Personal'}
                className="flex min-w-0 max-w-52 items-center gap-1 rounded-md px-1 py-2 sm:gap-2 sm:px-2 text-sm font-medium hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
              >
                {active ? (
                  <Building2 className="hidden size-4 shrink-0 text-primary sm:block" />
                ) : (
                  <UserRound className="hidden size-4 shrink-0 text-primary sm:block" />
                )}
                <span className="truncate">{active?.name ?? 'Personal'}</span>
                <ChevronsUpDown className="size-4 shrink-0 text-muted-foreground" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="w-64 max-w-[85vw]">
                <DropdownMenuLabel>Switch workspace</DropdownMenuLabel>
                <DropdownMenuItem asChild>
                  <Link to="/dashboard">
                    <UserRound />
                    Personal
                    {!active && <Check className="ml-auto" aria-label="Current workspace" />}
                  </Link>
                </DropdownMenuItem>
                {!!spaces.length && (
                  <>
                    <DropdownMenuSeparator />
                    <div className="max-h-[45vh] overflow-y-auto">
                      {spaces.map((w) => (
                        <DropdownMenuItem key={w.id} asChild>
                          <a href={'/dashboard/workspaces?org=' + encodeURIComponent(w.id)}>
                            <Building2 />
                            <span className="truncate">{w.name}</span>
                            {active?.id === w.id && (
                              <Check className="ml-auto shrink-0" aria-label="Current workspace" />
                            )}
                          </a>
                        </DropdownMenuItem>
                      ))}
                    </div>
                  </>
                )}
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild>
                  <a href="/dashboard/workspaces?org=&setup=1">
                    <Plus />
                    Start or join a team
                  </a>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
          {!onboarding && !isGuest && (
            <nav aria-label="Main" className="flex h-full shrink-0 items-stretch sm:ml-2 sm:gap-1">
              {[
                { label: 'Links', href: home, Icon: Link2, current: inLinks },
                ...(active?.role === 'guest'
                  ? []
                  : [{ label: 'Tools', href: '/dashboard/tools?org=' + org, Icon: LayoutGrid, current: inTools }]),
              ].map(({ label, href, Icon, current }) => (
                <a
                  key={label}
                  href={href}
                  aria-current={current ? 'page' : undefined}
                  className={
                    'flex items-center gap-2 border-b-2 px-2 pt-0.5 text-sm font-medium focus-visible:outline-2 focus-visible:outline-primary sm:px-3 ' +
                    (current
                      ? 'border-primary text-primary'
                      : 'border-transparent text-muted-foreground hover:text-foreground')
                  }
                >
                  <Icon className="hidden size-4 sm:block" aria-hidden />
                  {label}
                </a>
              ))}
            </nav>
          )}
          {isGuest && (
            <Link to="/dashboard" className="flex items-center gap-2 text-sm">
              <Link2 className="size-4" />
              Shared links
            </Link>
          )}

          <div className="ml-auto flex shrink-0 items-center gap-0 sm:gap-1">
            {isGuest && (
              <span className="mr-1 hidden items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium text-muted-foreground sm:inline-flex">
                <Eye className="size-3.5" /> Read-only
              </span>
            )}
            <ThemeToggle />
            <DropdownMenu>
              <DropdownMenuTrigger
                className="ml-1 grid size-8 cursor-pointer place-items-center rounded-full bg-secondary text-xs font-semibold uppercase text-secondary-foreground ring-offset-2 ring-offset-background transition hover:ring-2 hover:ring-border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                aria-label="Account menu"
              >
                {(user.name || user.email).slice(0, 1)}
              </DropdownMenuTrigger>
              <DropdownMenuContent className="w-60">
                <DropdownMenuLabel className="grid gap-0.5">
                  <span className="truncate font-medium">{user.name}</span>
                  <span className="truncate text-xs font-normal text-muted-foreground">{user.email}</span>
                  <span className="mt-1 text-xs font-normal text-muted-foreground">
                    {ROLE_LABELS[user.role] ?? user.role}
                  </span>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                {!isGuest && (
                  <DropdownMenuItem asChild>
                    <Link to="/dashboard/settings">
                      <Settings /> Account settings
                    </Link>
                  </DropdownMenuItem>
                )}
                {!onboarding && user.role === 'admin' && (
                  <DropdownMenuItem asChild>
                    <Link to="/dashboard/users">
                      <Shield />
                      Instance administration
                    </Link>
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem onSelect={onSignOut}>
                  <LogOut /> Sign out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
        <Outlet />
      </main>
    </div>
  )
}
