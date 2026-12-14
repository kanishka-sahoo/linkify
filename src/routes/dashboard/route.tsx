import { DecisionProvider } from '~/components/confirm-dialog'
import { Avatar, AvatarFallback } from '~/components/ui/avatar'
import { Badge } from '~/components/ui/badge'
import { Button } from '~/components/ui/button'
import { Separator } from '~/components/ui/separator'
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '~/components/ui/breadcrumb'
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarRail,
  SidebarTrigger,
} from '~/components/ui/sidebar'
import { DashboardSkeleton } from '~/components/route-status'
import { Link, Outlet, createFileRoute, redirect, useRouter, useRouterState } from '@tanstack/react-router'
import { useState } from 'react'
import { toast } from 'sonner'
import {
  Building2,
  Check,
  ChevronsUpDown,
  ContactRound,
  Eye,
  GitBranch,
  LayoutGrid,
  Link2,
  LogOut,
  Plus,
  QrCode,
  Settings,
  Shield,
  UserPlus,
  UserRound,
  Users,
} from 'lucide-react'

import { getBootstrap } from '~/lib/session'
import { authClient } from '~/lib/auth-client'
import { ThemeToggle } from '~/components/theme-toggle'
import { BrandMark } from '~/components/auth-shell'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '~/components/ui/dropdown-menu'

export const Route = createFileRoute('/dashboard')({
  beforeLoad: async ({ location }) => {
    const { needsSetup, user, sessionToken, shortBase, spaces, deviceAccounts } = await getBootstrap()
    if (needsSetup) throw redirect({ to: '/setup' })
    if (!user) throw redirect({ to: '/login' })
    if (
      location.pathname !== '/dashboard/settings' &&
      (user.mustChangePassword || ((user.role === 'admin' || user.mustEnrollTwoFactor) && !user.twoFactorEnabled))
    ) {
      throw redirect({ to: '/dashboard/settings' })
    }
    return { user, sessionToken, shortBase, spaces, deviceAccounts }
  },
  component: DashboardLayout,
  pendingComponent: DashboardSkeleton,
  pendingMs: 200,
})

const ROLE_LABELS: Record<string, string> = { admin: 'Administrator', user: 'Member', guest: 'Guest · Read-only' }

function DashboardLayout() {
  const router = useRouter()
  const { user, sessionToken, spaces, deviceAccounts } = Route.useRouteContext()
  const [switching, setSwitching] = useState(false)
  const otherAccounts = deviceAccounts.filter((a) => !a.current)
  const loc = useRouterState({ select: (s) => s.location })
  const params = new URLSearchParams(loc.searchStr)
  const active = ['/dashboard/workspaces', '/dashboard/bio', '/dashboard/tools'].includes(loc.pathname)
    ? spaces.find((w) => w.id === params.get('org'))
    : undefined
  const org = encodeURIComponent(active?.id ?? '')
  const home = active ? '/dashboard/workspaces?org=' + org : '/dashboard'
  const inWorkspace = loc.pathname === '/dashboard/workspaces'
  const isBio = loc.pathname === '/dashboard/bio'
  const isQrStudio = inWorkspace && params.has('studio')
  const isOperations = inWorkspace && params.get('view') === 'Operations'
  const isPeople = inWorkspace && params.get('view') === 'People & teams'
  const isTools = loc.pathname === '/dashboard/tools'
  const isSettings = loc.pathname === '/dashboard/settings'
  const isUsers = loc.pathname === '/dashboard/users'
  const isLinks =
    loc.pathname === '/dashboard' ||
    loc.pathname.startsWith('/dashboard/links/') ||
    (inWorkspace && !isQrStudio && !isOperations && !isPeople && !params.has('setup') && !params.get('view'))

  const isGuest = user.role === 'guest'
  const isWorkspaceGuest = active?.role === 'guest'
  // Until a forced password change or 2FA enrollment is done, Settings is the only page that opens.
  const onboarding = Boolean(
    user.mustChangePassword || ((user.role === 'admin' || user.mustEnrollTwoFactor) && !user.twoFactorEnabled),
  )

  async function onSwitchAccount(targetToken: string) {
    if (switching) return
    setSwitching(true)
    try {
      const { error } = await authClient.multiSession.setActive({ sessionToken: targetToken })
      if (error) {
        toast.error(error.message ?? 'Could not switch account. It may have been signed out.')
        router.invalidate()
        return
      }
      // Full navigation ensures all in-memory React state and router caches belong only to the new account.
      window.location.assign('/dashboard')
    } catch {
      toast.error('Could not switch account. Try signing in again.')
    } finally {
      setSwitching(false)
    }
  }

  async function onSignOut() {
    if (otherAccounts.length > 0 && sessionToken) {
      setSwitching(true)
      try {
        const revokeRes = await authClient.multiSession.revoke({ sessionToken })
        if (revokeRes.error) {
          toast.error(revokeRes.error.message ?? 'Could not sign out of this account. Try again.')
          return
        }
        const next = otherAccounts[0]
        const switchRes = await authClient.multiSession.setActive({ sessionToken: next.sessionToken })
        if (switchRes.error) {
          // Do not call global signOut() here, which would revoke unrelated accounts on this device.
          window.location.assign('/login')
          return
        }
        window.location.assign('/dashboard')
        return
      } catch {
        toast.error('Could not sign out of this account. Try again.')
        return
      } finally {
        setSwitching(false)
      }
    }
    await authClient.signOut()
    router.navigate({ to: '/login' })
  }

  async function onSignOutAll() {
    await authClient.signOut()
    window.location.assign('/login')
  }

  const currentSection = isSettings
    ? 'Settings'
    : isUsers
      ? 'Administration'
      : isBio
        ? 'Link in bio'
        : isQrStudio
          ? 'QR Studio'
          : isOperations
            ? 'Operations'
            : isPeople
              ? 'People & teams'
              : isTools
                ? 'Tools'
                : loc.pathname.startsWith('/dashboard/links/')
                  ? 'Analytics'
                  : inWorkspace && params.get('setup') === '1'
                    ? 'Start or join a team'
                    : isGuest
                      ? 'Shared links'
                      : 'Links'

  if (onboarding) {
    return (
      <div className="dashboard flex min-h-dvh flex-col bg-background">
        <a className="sr-only focus:not-sr-only" href="#workspace">
          Skip to content
        </a>
        <header className="sticky top-0 z-40 border-b bg-background/85 backdrop-blur-md">
          <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-3 px-4 sm:px-6">
            <div className="flex items-center gap-2.5">
              <BrandMark className="size-7" />
              <span className="text-sm font-semibold tracking-tight">Linkify</span>
              <Badge variant="secondary" className="text-[11px] font-medium">
                Account setup
              </Badge>
            </div>
            <div className="flex items-center gap-1.5">
              <ThemeToggle />
              <Button variant="ghost" size="sm" onClick={onSignOut}>
                <LogOut data-icon="inline-start" />
                Sign out
              </Button>
            </div>
          </div>
        </header>
        <main id="workspace" tabIndex={-1} className="mx-auto w-full max-w-3xl flex-1 px-4 py-10 sm:px-6 sm:py-14">
          <DecisionProvider key={loc.pathname}>
            <Outlet />
          </DecisionProvider>
        </main>
      </div>
    )
  }

  return (
    <SidebarProvider>
      <a className="sr-only focus:not-sr-only" href="#workspace">
        Skip to content
      </a>
      <Sidebar collapsible="icon" variant="inset">
        <SidebarHeader className="p-2">
          <SidebarMenu>
            <SidebarMenuItem>
              {isGuest ? (
                <SidebarMenuButton size="lg" asChild tooltip="Linkify">
                  <Link to="/dashboard">
                    <BrandMark className="size-7" />
                    <div className="flex min-w-0 flex-1 flex-col text-left leading-tight">
                      <span className="truncate text-sm font-semibold">Linkify</span>
                      <span className="truncate text-xs text-muted-foreground">Guest access</span>
                    </div>
                  </Link>
                </SidebarMenuButton>
              ) : (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <SidebarMenuButton
                      size="lg"
                      aria-label="Switch workspace"
                      tooltip={active?.name ?? 'Personal'}
                      className="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground"
                    >
                      <BrandMark className="size-7" />
                      <div className="flex min-w-0 flex-1 flex-col text-left leading-tight">
                        <span className="truncate text-sm font-semibold">{active?.name ?? 'Personal'}</span>
                        <span className="truncate text-[11px] text-muted-foreground">
                          {active ? `Team · ${active.role}` : 'Linkify workspace'}
                        </span>
                      </div>
                      <ChevronsUpDown className="ml-auto size-4 shrink-0 text-muted-foreground" />
                    </SidebarMenuButton>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent
                    align="start"
                    sideOffset={6}
                    className="w-(--radix-dropdown-menu-trigger-width) min-w-60"
                  >
                    <DropdownMenuGroup>
                      <DropdownMenuLabel className="text-xs text-muted-foreground">Workspaces</DropdownMenuLabel>
                      <DropdownMenuItem asChild>
                        <Link to="/dashboard">
                          <UserRound />
                          <span>Personal</span>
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
                          <span>Start or join a team</span>
                        </a>
                      </DropdownMenuItem>
                    </DropdownMenuGroup>
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarHeader>

        <SidebarContent>
          <SidebarGroup>
            <SidebarGroupLabel>Workspace</SidebarGroupLabel>
            <SidebarGroupContent>
              <nav aria-label="Main">
                <SidebarMenu>
                  <SidebarMenuItem>
                    <SidebarMenuButton asChild isActive={isLinks} tooltip={isGuest ? 'Shared links' : 'Links'}>
                      <a href={home} aria-current={isLinks ? 'page' : undefined}>
                        <Link2 />
                        <span>{isGuest ? 'Shared links' : 'Links'}</span>
                      </a>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                  {!isGuest && !isWorkspaceGuest && (
                    <>
                      <SidebarMenuItem>
                        <SidebarMenuButton asChild isActive={isTools} tooltip="Tools">
                          <a href={'/dashboard/tools?org=' + org} aria-current={isTools ? 'page' : undefined}>
                            <LayoutGrid />
                            <span>Tools</span>
                          </a>
                        </SidebarMenuButton>
                      </SidebarMenuItem>
                      <SidebarMenuItem>
                        <SidebarMenuButton asChild isActive={isQrStudio} tooltip="QR Studio">
                          <a href={'/dashboard/workspaces?org=' + org + '&studio='} aria-current={isQrStudio ? 'page' : undefined}>
                            <QrCode />
                            <span>QR Studio</span>
                          </a>
                        </SidebarMenuButton>
                      </SidebarMenuItem>
                      <SidebarMenuItem>
                        <SidebarMenuButton asChild isActive={isBio} tooltip="Link in bio">
                          <a href={'/dashboard/bio?org=' + org} aria-current={isBio ? 'page' : undefined}>
                            <ContactRound />
                            <span>Link in bio</span>
                          </a>
                        </SidebarMenuButton>
                      </SidebarMenuItem>
                      <SidebarMenuItem>
                        <SidebarMenuButton asChild isActive={isOperations} tooltip="Operations">
                          <a href={'/dashboard/workspaces?org=' + org + '&view=Operations'} aria-current={isOperations ? 'page' : undefined}>
                            <GitBranch />
                            <span>Operations</span>
                          </a>
                        </SidebarMenuButton>
                      </SidebarMenuItem>
                      {active && (
                        <SidebarMenuItem>
                          <SidebarMenuButton asChild isActive={isPeople} tooltip="People & teams">
                            <a href={'/dashboard/workspaces?org=' + org + '&view=People+%26+teams'} aria-current={isPeople ? 'page' : undefined}>
                              <Users />
                              <span>People & teams</span>
                            </a>
                          </SidebarMenuButton>
                        </SidebarMenuItem>
                      )}
                    </>
                  )}
                </SidebarMenu>
              </nav>
            </SidebarGroupContent>
          </SidebarGroup>

          {!isGuest && (
            <SidebarGroup>
              <SidebarGroupLabel>Account</SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu>
                  <SidebarMenuItem>
                    <SidebarMenuButton asChild isActive={isSettings} tooltip="Settings">
                      <Link to="/dashboard/settings">
                        <Settings />
                        <span>Settings</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                  {user.role === 'admin' && (
                    <SidebarMenuItem>
                      <SidebarMenuButton asChild isActive={isUsers} tooltip="Administration">
                        <Link to="/dashboard/users">
                          <Shield />
                          <span>Administration</span>
                        </Link>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  )}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          )}
        </SidebarContent>

        <SidebarFooter className="p-2">
          <SidebarMenu>
            <SidebarMenuItem>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <SidebarMenuButton
                    size="lg"
                    aria-label="Account menu"
                    tooltip={user.name || user.email}
                    className="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground"
                  >
                    <Avatar className="size-7 rounded-md">
                      <AvatarFallback className="rounded-md bg-primary text-[11px] font-semibold uppercase text-primary-foreground">
                        {(user.name || user.email).slice(0, 1)}
                      </AvatarFallback>
                    </Avatar>
                    <div className="flex min-w-0 flex-1 flex-col text-left leading-tight">
                      <span className="truncate text-xs font-medium">{user.name || 'Account'}</span>
                      <span className="truncate text-[11px] text-muted-foreground">{user.email}</span>
                    </div>
                    <ChevronsUpDown className="ml-auto size-4 shrink-0 text-muted-foreground" />
                  </SidebarMenuButton>
                </DropdownMenuTrigger>
                <DropdownMenuContent
                  side="top"
                  align="start"
                  sideOffset={6}
                  className="w-(--radix-dropdown-menu-trigger-width) min-w-64"
                >
                  <DropdownMenuGroup>
                    <DropdownMenuLabel className="flex flex-col gap-0.5 font-normal">
                      <span className="truncate text-sm font-medium text-foreground">{user.name}</span>
                      <span className="truncate text-xs text-muted-foreground">{user.email}</span>
                      <span className="mt-0.5 text-[11px] text-muted-foreground">
                        {ROLE_LABELS[user.role] ?? user.role}
                      </span>
                    </DropdownMenuLabel>
                    {otherAccounts.length > 0 && (
                      <>
                        <DropdownMenuSeparator />
                        <DropdownMenuLabel className="text-[11px] font-medium text-muted-foreground">
                          Switch account
                        </DropdownMenuLabel>
                        {otherAccounts.map((acc) => (
                          <DropdownMenuItem
                            key={acc.userId}
                            disabled={switching}
                            onSelect={() => void onSwitchAccount(acc.sessionToken)}
                            className="gap-2.5 py-2"
                          >
                            <Avatar className="size-6 shrink-0 rounded-md">
                              <AvatarFallback className="rounded-md bg-secondary text-[10px] font-semibold uppercase text-secondary-foreground">
                                {(acc.name || acc.email).slice(0, 1)}
                              </AvatarFallback>
                            </Avatar>
                            <div className="flex min-w-0 flex-1 flex-col leading-tight">
                              <span className="truncate text-xs font-medium">{acc.name}</span>
                              <span className="truncate text-[11px] text-muted-foreground">{acc.email}</span>
                            </div>
                          </DropdownMenuItem>
                        ))}
                      </>
                    )}
                    {deviceAccounts.length < 5 && (
                      <>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem asChild>
                          <Link to="/login" search={{ add: true }}>
                            <UserPlus />
                            <span>Add another account</span>
                          </Link>
                        </DropdownMenuItem>
                      </>
                    )}
                    <DropdownMenuSeparator />
                    {!isGuest && (
                      <DropdownMenuItem asChild>
                        <Link to="/dashboard/settings">
                          <Settings />
                          <span>Account settings</span>
                        </Link>
                      </DropdownMenuItem>
                    )}
                    {user.role === 'admin' && (
                      <DropdownMenuItem asChild>
                        <Link to="/dashboard/users">
                          <Shield />
                          <span>Instance administration</span>
                        </Link>
                      </DropdownMenuItem>
                    )}
                    <DropdownMenuSeparator />
                    <DropdownMenuItem disabled={switching} onSelect={() => void onSignOut()}>
                      <LogOut />
                      <span>{otherAccounts.length > 0 ? 'Sign out of this account' : 'Sign out'}</span>
                    </DropdownMenuItem>
                    {otherAccounts.length > 0 && (
                      <DropdownMenuItem disabled={switching} onSelect={() => void onSignOutAll()}>
                        <LogOut />
                        <span>Sign out all accounts</span>
                      </DropdownMenuItem>
                    )}
                  </DropdownMenuGroup>
                </DropdownMenuContent>
              </DropdownMenu>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarFooter>
        <SidebarRail />
      </Sidebar>

      <SidebarInset className="min-w-0">
        <header className="sticky top-0 z-30 flex h-13 shrink-0 items-center gap-2 border-b bg-background/85 px-4 backdrop-blur-md">
          <SidebarTrigger className="-ml-1" />
          <Separator orientation="vertical" className="mr-1 data-[orientation=vertical]:h-4" />
          <Breadcrumb className="min-w-0">
            <BreadcrumbList>
              <BreadcrumbItem className="hidden sm:inline-flex">
                <BreadcrumbLink asChild>
                  <a href={home} className="truncate max-w-44">
                    {active?.name ?? 'Personal'}
                  </a>
                </BreadcrumbLink>
              </BreadcrumbItem>
              <BreadcrumbSeparator className="hidden sm:inline-flex" />
              <BreadcrumbItem>
                <BreadcrumbPage className="font-medium text-foreground">{currentSection}</BreadcrumbPage>
              </BreadcrumbItem>
            </BreadcrumbList>
          </Breadcrumb>
          <div className="ml-auto flex items-center gap-2">
            {isGuest && (
              <Badge variant="outline" className="hidden gap-1.5 text-xs font-normal text-muted-foreground sm:inline-flex">
                <Eye className="size-3" /> Read-only
              </Badge>
            )}
            <ThemeToggle />
          </div>
        </header>
        <main id="workspace" tabIndex={-1} className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-8 sm:py-8">
          <DecisionProvider key={loc.pathname}>
            <Outlet />
          </DecisionProvider>
        </main>
      </SidebarInset>
    </SidebarProvider>
  )
}
