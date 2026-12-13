import { DecisionProvider } from '~/components/confirm-dialog'
import { Avatar, AvatarFallback } from '~/components/ui/avatar'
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
  DropdownMenuGroup,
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
  const accountPage = loc.pathname === '/dashboard/settings' || loc.pathname === '/dashboard/users'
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
    <div className="dashboard min-h-dvh bg-sidebar">
      <a className="sr-only focus:not-sr-only" href="#workspace">
        Skip to content
      </a>
      <header className="sticky top-0 z-40 border-b bg-background/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-1 px-2 min-[380px]:px-4 sm:gap-3 sm:px-6">
          <a
            href={home}
            aria-label="Linkify home"
            className="flex shrink-0 items-center gap-2 rounded-md text-lg font-bold tracking-tight"
          >
            <BrandMark className="size-8 max-[360px]:size-6" />
            <span className="hidden sm:inline">Linkify</span>
          </a>

          {!onboarding && !isGuest && (
            <DropdownMenu>
              <DropdownMenuTrigger
                aria-label="Switch workspace"
                title={active?.name ?? 'Personal'}
                className="flex min-w-0 max-w-52 max-[360px]:text-xs items-center gap-1 rounded-md px-1 py-2 sm:gap-2 sm:px-2 text-sm font-medium hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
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
                <DropdownMenuGroup>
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
                </DropdownMenuGroup>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
          {!onboarding && !isGuest && (
            <nav aria-label="Main" className="main-nav flex shrink-0 items-center gap-1 sm:ml-2">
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
                    'flex items-center gap-2 rounded-lg px-2 py-2 text-sm font-medium focus-visible:outline-2 focus-visible:outline-primary sm:px-3 ' +
                    (current ? 'bg-accent text-foreground' : 'text-muted-foreground hover:text-foreground')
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
                className="ml-1 flex h-9 cursor-pointer items-center gap-2 rounded-full text-sm font-medium text-secondary-foreground sm:pr-2 ring-offset-2 ring-offset-background transition hover:ring-2 hover:ring-border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                aria-label="Account menu"
                title="Account menu"
                data-active={accountPage}
              >
                <Avatar>
                  <AvatarFallback className="text-xs font-semibold uppercase">
                    {(user.name || user.email).slice(0, 1)}
                  </AvatarFallback>
                </Avatar>
                <span className="hidden md:inline">Account</span>
                <ChevronsUpDown className="hidden size-4 text-muted-foreground md:block" />
              </DropdownMenuTrigger>
              <DropdownMenuContent className="w-60">
                <DropdownMenuGroup>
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
                </DropdownMenuGroup>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </header>
      <main id="workspace" tabIndex={-1} className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-10">
        <DecisionProvider key={loc.pathname}>
          <Outlet />
        </DecisionProvider>
      </main>
    </div>
  )
}
