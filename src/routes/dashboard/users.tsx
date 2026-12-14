import { Link2, Settings } from 'lucide-react'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '~/components/ui/tabs'
import { useDecision } from '~/components/confirm-dialog'
import { DropdownMenuGroup } from '~/components/ui/dropdown-menu'
import { createFileRoute, redirect, useRouter } from '@tanstack/react-router'
import { useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import {
  ArrowRightLeft,
  Check,
  Eye,
  KeyRound,
  LogOut,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  ShieldAlert,
  ShieldCheck,
  ShieldMinus,
  ShieldOff,
  ShieldPlus,
  Trash2,
  UserCheck,
  UserX,
} from 'lucide-react'
import { authClient } from '~/lib/auth-client'
import {
  instanceSummary,
  setStudioPolicy,
  setWorkspaceCreation,
  createGuest,
  createUser,
  deactivateUser,
  deleteUser,
  forcePasswordReset,
  listUsers,
  reactivateUser,
  resetUserTwoFactor,
  revokeUserSessions,
  setGuestAccess,
  setRequireTwoFactor,
  setUserRole,
  takeOverLinks,
  updateUser,
} from '~/lib/users'
import { Avatar, AvatarFallback } from '~/components/ui/avatar'
import { InputGroup, InputGroupAddon, InputGroupInput } from '~/components/ui/input-group'
import { Button } from '~/components/ui/button'
import { Input } from '~/components/ui/input'
import { PasswordInput } from '~/components/password-input'
import { Label } from '~/components/ui/label'
import { Checkbox } from '~/components/ui/checkbox'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '~/components/ui/dropdown-menu'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '~/components/ui/table'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '~/components/ui/dialog'
import { LocalTime } from '~/components/local-time'
import { PageHeader } from '~/components/page-header'
import { Segmented } from '~/components/ui/segmented'
import { Select } from '~/components/ui/select'
import { useConfirm } from '~/components/confirm-dialog'
import { cn } from '~/lib/utils'

export const Route = createFileRoute('/dashboard/users')({
  beforeLoad: ({ context }) => {
    if (context.user.role !== 'admin') throw redirect({ to: '/dashboard' })
  },
  loader: async () => {
    const [users, summary] = await Promise.all([listUsers(), instanceSummary()])
    return { users, summary }
  },
  component: UsersPage,
})

const plural = (count: number) => `${count} link${count === 1 ? '' : 's'}`

const FILTERS = ['all', 'admin', 'user', 'guest', 'deactivated', 'no2fa'] as const
type Filter = (typeof FILTERS)[number]
const FILTER_LABELS: Record<Filter, string> = {
  all: 'All roles',
  admin: 'Admins',
  user: 'Members',
  guest: 'Guests',
  deactivated: 'Deactivated',
  no2fa: '2FA off',
}
const MATCH: Record<
  Filter,
  (u: { role: string; deactivatedAt: unknown; twoFactorEnabled?: boolean | null }) => boolean
> = {
  all: () => true,
  admin: (u) => u.role === 'admin',
  user: (u) => u.role === 'user',
  guest: (u) => u.role === 'guest',
  deactivated: (u) => Boolean(u.deactivatedAt),
  no2fa: (u) => !u.twoFactorEnabled && !u.deactivatedAt && u.role !== 'guest',
}

type UserRow = Awaited<ReturnType<typeof listUsers>>[number]

function UsersPage() {
  const { decide } = useDecision()
  const { summary } = Route.useLoaderData()
  const [tab, setTab] = useState('Users')
  const [saving, setSaving] = useState(false)
  const [filter, search] = useState('')
  const router = useRouter()
  const matches = summary.organizations.filter((o) => o.name.toLowerCase().includes(filter.toLowerCase()))
  return (
    <div className="grid min-w-0 grid-cols-1 gap-5">
      <PageHeader title="Administration" description="Manage users and organizations across all workspaces." />
      <Tabs value={tab} onValueChange={setTab} className="min-w-0 gap-5">
        <TabsList aria-label="Instance administration" variant="line" className="max-w-full">
          {['Users', 'Organizations', 'Settings'].map((t) => (
            <TabsTrigger key={t} value={t}>
              {t}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent key={tab} value={tab} className="min-w-0">
          {tab === 'Users' ? (
            <Accounts />
          ) : tab === 'Organizations' ? (
            <section className="grid min-w-0 gap-4">
              <p className="text-sm text-muted-foreground">
                Only organizations you belong to can be opened here. Link destinations stay within each workspace.
              </p>
              <Input
                type="search"
                aria-label="Find organization"
                placeholder="Find an organization"
                value={filter}
                onChange={(e) => search(e.target.value)}
                className="max-w-sm bg-card"
              />
              <ul className="divide-y rounded-xl border bg-card px-4 text-sm">
                {matches.map((o) => (
                  <li key={o.id} className="flex flex-wrap items-center justify-between gap-3 py-4">
                    <div className="min-w-0">
                      <strong className="break-all">{o.name}</strong>
                      <p className="text-muted-foreground">
                        {o.members} active · {o.teams} {o.teams === 1 ? 'team' : 'teams'}
                        {o.identity ? ' · Identity enabled' : ''}
                      </p>
                    </div>
                    {o.joined && (
                      <a
                        href={'/dashboard/workspaces?org=' + encodeURIComponent(o.id)}
                        className="font-medium text-primary"
                      >
                        Open workspace
                      </a>
                    )}
                  </li>
                ))}
                {!matches.length && (
                  <li className="py-6">{filter ? 'No matching organizations.' : 'No shared workspaces yet.'}</li>
                )}
              </ul>
            </section>
          ) : (
            <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl border bg-card p-5 text-sm">
              <div className="max-w-xl">
                <h2 className="font-semibold">New shared workspaces</h2>
                <p className="mt-1 text-muted-foreground">
                  {summary.locked
                    ? 'Disabled by LINKIFY_ORGANIZATIONS on the server.'
                    : 'Allow users with two-factor authentication to start teams. Existing workspaces and invitations always remain available.'}
                </p>
              </div>
              <Button
                variant="outline"
                aria-pressed={summary.creation}
                disabled={saving || summary.locked}
                onClick={async () => {
                  setSaving(true)
                  try {
                    await setWorkspaceCreation({ data: !summary.creation })
                    await router.invalidate()
                    toast.success('Creation policy updated')
                  } catch (e) {
                    toast.error((e as Error).message)
                  } finally {
                    setSaving(false)
                  }
                }}
              >
                {summary.creation ? 'Disable creation' : 'Enable creation'}
              </Button>
              <div className="flex w-full flex-wrap items-center justify-between gap-4 border-t pt-4">
                <div className="max-w-xl">
                  <h2 className="font-semibold">QR Studio availability</h2>
                  <p className="mt-1 text-muted-foreground">
                    {summary.studioLocked
                      ? 'Disabled by LINKIFY_QR_STUDIO on the server.'
                      : 'Let users and workspace owners opt in. Quick QR downloads and existing printed codes stay available.'}
                  </p>
                  <p className="mt-2 text-muted-foreground">
                    {summary.inventory.designs} designs · {summary.inventory.active} active placement URLs
                  </p>
                </div>
                <Button
                  variant="outline"
                  disabled={saving || summary.studioLocked}
                  onClick={async () => {
                    if (
                      summary.studio &&
                      !(await decide(
                        'Disable QR Studio',
                        true,
                        'Disable QR Studio for everyone? Saved designs and published placements will remain. Active local exports will stop at the next access check.',
                      ))
                    )
                      return
                    setSaving(true)
                    try {
                      await setStudioPolicy({ data: !summary.studio })
                      await router.invalidate()
                    } catch (e) {
                      toast.error((e as Error).message)
                    } finally {
                      setSaving(false)
                    }
                  }}
                >
                  {summary.studio && !summary.studioLocked ? 'Disable QR Studio' : 'Allow QR Studio'}
                </Button>
              </div>
            </section>
          )}
        </TabsContent>
      </Tabs>
    </div>
  )
}
function Accounts() {
  const router = useRouter()
  const { users } = Route.useLoaderData()
  const [myId, setMyId] = useState<string | null>(null)
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [guestOpen, setGuestOpen] = useState(false)
  const [accessFor, setAccessFor] = useState<UserRow | null>(null)
  const [editingUser, setEditingUser] = useState<UserRow | null>(null)
  const [resetPasswordFor, setResetPasswordFor] = useState<UserRow | null>(null)
  // Deactivated accounts aren't offered; access a guest already has to one is kept as-is.
  const owners = users.filter((u) => u.role !== 'guest' && !u.deactivatedAt)
  const [ask, confirmDialog] = useConfirm()
  const [filter, setFilter] = useState<Filter>('all')
  const [query, setQuery] = useState('')

  useEffect(() => {
    authClient.getSession().then(({ data }) => setMyId(data?.user.id ?? null))
  }, [])

  async function add(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    try {
      await createUser({ data: { name, email, username, password } })
      toast.success(`Account created for ${email}`)
      setOpen(false)
      setName('')
      setEmail('')
      setUsername('')
      setPassword('')
      router.invalidate()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to create user')
    } finally {
      setLoading(false)
    }
  }

  async function remove(id: string, userEmail: string, linkCount: number) {
    const links = linkCount === 0 ? '' : `Their ${plural(linkCount)} and analytics move to you. `
    if (
      (await ask({
        title: `Delete ${userEmail}?`,
        description: `${links}Their API keys are deleted and they’re signed out everywhere. This can’t be undone.`,
        action: 'Delete account',
        destructive: true,
      })) === null
    )
      return
    try {
      const { transferred } = await deleteUser({ data: { id } })
      toast.success(transferred ? `Account deleted; ${plural(transferred)} moved to you` : 'Account deleted')
      router.invalidate()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete user')
    }
  }

  async function takeOver(id: string, userEmail: string, linkCount: number) {
    if (
      (await ask({
        title: `Take over ${plural(linkCount)}?`,
        description: `You become the owner of ${userEmail}’s links and their analytics. They lose access to them.`,
        action: 'Take over links',
      })) === null
    )
      return
    try {
      const { count } = await takeOverLinks({ data: { id } })
      toast.success(`${plural(count)} moved to you`)
      router.invalidate()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to take over links')
    }
  }

  async function deactivate(id: string, userEmail: string) {
    if (
      (await ask({
        title: `Deactivate ${userEmail}?`,
        description:
          'They’re signed out and can’t sign in or use API keys. Their links keep working until you take them over.',
        action: 'Deactivate',
        destructive: true,
      })) === null
    )
      return
    try {
      await deactivateUser({ data: { id } })
      toast.success('Account deactivated')
      router.invalidate()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to deactivate user')
    }
  }

  async function reactivate(id: string) {
    try {
      await reactivateUser({ data: { id } })
      toast.success('Account reactivated')
      router.invalidate()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to reactivate user')
    }
  }

  async function toggleRole(id: string, userEmail: string, currentRole: string) {
    const next = currentRole === 'admin' ? 'user' : 'admin'
    if (
      (await ask(
        next === 'admin'
          ? {
              title: `Make ${userEmail} an admin?`,
              description: 'Admins can add, change, and delete any account, and must use two-factor authentication.',
              action: 'Make admin',
            }
          : {
              title: `Remove admin access from ${userEmail}?`,
              description: 'They keep their links and become a regular member.',
              action: 'Remove admin',
            },
      )) === null
    )
      return
    try {
      await setUserRole({ data: { id, role: next } })
      toast.success(next === 'admin' ? 'Admin access granted' : 'Admin access revoked')
      router.invalidate()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to change role')
    }
  }

  async function toggleRequireTwoFactor(u: UserRow) {
    const next = !u.mustEnrollTwoFactor
    if (
      next &&
      (await ask({
        title: `Require 2FA for ${u.email}?`,
        description:
          'They will be signed out immediately and must enroll an authenticator app before accessing Linkify on next login.',
        action: 'Require 2FA',
      })) === null
    )
      return
    try {
      await setRequireTwoFactor({ data: { id: u.id, required: next } })
      toast.success(next ? '2FA enrollment required on next login' : '2FA requirement cleared')
      router.invalidate()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to update 2FA requirement')
    }
  }

  async function resetTwoFactor(u: UserRow) {
    if (
      (await ask({
        title: `Reset 2FA for ${u.email}?`,
        description:
          'Their existing authenticator app and backup codes will be removed, all sessions will be ended, and they must enroll a new authenticator on next login.',
        action: 'Reset 2FA',
        destructive: true,
      })) === null
    )
      return
    try {
      await resetUserTwoFactor({ data: { id: u.id } })
      toast.success('2FA reset; user must re-enroll on next login')
      router.invalidate()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to reset 2FA')
    }
  }

  async function signOutSessions(u: UserRow) {
    if (
      (await ask({
        title: `Sign out ${u.email} everywhere?`,
        description: 'All active browser sessions for this account will be terminated immediately.',
        action: 'Sign out everywhere',
        destructive: true,
      })) === null
    )
      return
    try {
      const { count } = await revokeUserSessions({ data: { id: u.id } })
      toast.success(count === 0 ? 'No active sessions to end' : `Ended ${count} active session${count === 1 ? '' : 's'}`)
      router.invalidate()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to revoke sessions')
    }
  }

  const counts = useMemo(
    () => Object.fromEntries(FILTERS.map((f) => [f, users.filter(MATCH[f]).length])) as Record<Filter, number>,
    [users],
  )
  const visible = users.filter((u) => {
    const q = query.trim().toLowerCase()
    return MATCH[filter](u) && (!q || [u.name, u.email, u.username ?? ''].some((v) => v.toLowerCase().includes(q)))
  })

  return (
    <div className="grid grid-cols-1 gap-6">
      <div className="flex items-center justify-between gap-2">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" aria-label="More actions">
              <MoreHorizontal /> More
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            <DropdownMenuGroup>
              <DropdownMenuItem onSelect={() => setGuestOpen(true)}>
                <Eye />
                Add guest
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <a href="/dashboard?scope=instance">
                  <Link2 />
                  View all personal links
                </a>
              </DropdownMenuItem>
            </DropdownMenuGroup>
          </DropdownMenuContent>
        </DropdownMenu>
        <Button onClick={() => setOpen(true)}>
          <Plus data-icon="inline-start" /> Add member
        </Button>
      </div>
      {counts.no2fa > 0 && (
        <Button
          variant="ghost"
          size="content"
          type="button"
          onClick={() => setFilter(filter === 'no2fa' ? 'all' : 'no2fa')}
          aria-pressed={filter === 'no2fa'}
          className="flex cursor-pointer flex-wrap items-center gap-x-3 gap-y-2 rounded-xl bg-amber-500/10 px-4 py-3 text-left text-sm text-amber-950 transition-colors hover:bg-amber-500/15 dark:text-amber-100"
        >
          <ShieldAlert aria-hidden className="size-4 shrink-0" />
          <span className="min-w-0 flex-1 basis-56">
            <span className="font-medium">
              {counts.no2fa === 1
                ? `${users.find(MATCH.no2fa)?.name} has two-factor authentication turned off.`
                : `${counts.no2fa} active accounts have two-factor authentication turned off.`}
            </span>
          </span>
          <span className="shrink-0 font-medium underline underline-offset-4 max-sm:basis-full max-sm:pl-7">
            {filter === 'no2fa'
              ? 'Show all accounts'
              : counts.no2fa === 1
                ? 'Show account'
                : `Show ${counts.no2fa} accounts`}
          </span>
        </Button>
      )}

      <div className="flex flex-wrap gap-2 lg:flex-nowrap lg:items-center lg:justify-between lg:gap-3">
        <InputGroup className="min-w-0 basis-full bg-card lg:max-w-sm lg:flex-1 lg:basis-auto lg:mr-auto">
          <InputGroupAddon>
            <Search aria-hidden />
          </InputGroupAddon>
          <InputGroupInput
            type="search"
            aria-label="Search accounts"
            placeholder="Search users…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </InputGroup>
        <Select
          aria-label="Filter accounts"
          className="w-full sm:hidden [&_select]:bg-card"
          value={filter}
          onChange={(e) => setFilter(e.target.value as Filter)}
        >
          <optgroup label="Role">
            {(['all', 'admin', 'user', 'guest'] as const)
              .filter((f) => f === 'all' || counts[f] > 0)
              .map((f) => (
                <option key={f} value={f}>
                  {FILTER_LABELS[f]} ({counts[f]})
                </option>
              ))}
          </optgroup>
          <optgroup label="Status">
            {(['no2fa'] as const)
              .filter((f) => counts[f] > 0)
              .map((f) => (
                <option key={f} value={f}>
                  {FILTER_LABELS[f]} ({counts[f]})
                </option>
              ))}
          </optgroup>
        </Select>
        <div className="flex items-center gap-2 self-start">
          <Segmented
            label="Filter by role"
            value={filter === 'no2fa' || filter === 'deactivated' ? 'all' : filter}
            onChange={setFilter}
            className="max-sm:hidden md:max-lg:[&>button]:px-2"
            options={(['all', 'admin', 'user', 'guest'] as const)
              .filter((f) => f === 'all' || counts[f] > 0)
              .map((f) => ({
                value: f,
                label: (
                  <>
                    {FILTER_LABELS[f]} <span className="tabular-nums text-muted-foreground">{counts[f]}</span>
                  </>
                ),
              }))}
          />
          {counts.deactivated > 0 && (
            <Button
              variant="outline"
              aria-pressed={filter === 'deactivated'}
              onClick={() => setFilter(filter === 'deactivated' ? 'all' : 'deactivated')}
              className="h-9 bg-card aria-pressed:border-primary/40 aria-pressed:bg-accent aria-pressed:text-primary md:max-lg:px-2.5"
            >
              {filter === 'deactivated' ? <Check /> : null}Only deactivated{' '}
              <span className="tabular-nums text-muted-foreground">{counts.deactivated}</span>
            </Button>
          )}
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border bg-card">
        <Table>
          <TableHeader className="bg-muted/40 max-sm:hidden">
            <TableRow className="hover:bg-transparent">
              <TableHead className="pl-4">User</TableHead>
              <TableHead className="hidden sm:table-cell">Role</TableHead>
              <TableHead className="hidden whitespace-nowrap sm:table-cell">2FA</TableHead>
              <TableHead className="hidden md:table-cell">Links</TableHead>
              <TableHead className="hidden lg:table-cell">Joined</TableHead>
              <TableHead className="w-12 pr-4">
                <span className="sr-only">Actions</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {visible.length === 0 && (
              <TableRow className="hover:bg-transparent">
                <TableCell colSpan={6} className="py-10 text-center text-muted-foreground">
                  No accounts match.{' '}
                  <Button
                    variant="link"
                    size="content"
                    type="button"
                    className="cursor-pointer font-medium text-primary underline-offset-4 hover:underline"
                    onClick={() => {
                      setQuery('')
                      setFilter('all')
                    }}
                  >
                    Clear filters
                  </Button>
                </TableCell>
              </TableRow>
            )}
            {visible.map((u) => (
              <TableRow
                key={u.id}
                className={cn(u.deactivatedAt && 'bg-muted/60 text-muted-foreground dark:bg-muted/40')}
              >
                <TableCell className="w-full max-w-0 pl-4 md:w-[42%]">
                  <div className="flex min-w-0 items-center gap-3">
                    <Avatar className={cn('size-8 shrink-0', u.deactivatedAt && 'opacity-50')}>
                      <AvatarFallback className="text-xs font-semibold uppercase">
                        {(u.name || u.email).slice(0, 1)}
                      </AvatarFallback>
                    </Avatar>
                    <div className="grid min-w-0">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <span className="truncate font-medium">{u.name}</span>
                        {u.deactivatedAt && (
                          <span className="shrink-0 max-sm:mb-1">
                            <Pill tone="off">Deactivated</Pill>
                          </span>
                        )}
                        {u.mustChangePassword && !u.deactivatedAt && (
                          <span className="shrink-0">
                            <Pill tone="warn">Reset pending</Pill>
                          </span>
                        )}
                        {u.id === myId && (
                          <span className="shrink-0 rounded-md bg-secondary px-1.5 py-0.5 text-[11px] font-medium">
                            You
                          </span>
                        )}
                      </div>
                      <span className="truncate text-sm text-muted-foreground">
                        {u.email}
                        {u.username && `, @${u.username}`}
                      </span>
                      <span className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs sm:hidden">
                        <RolePill user={u} users={users} />
                        {u.role !== 'guest' &&
                          !u.deactivatedAt &&
                          (u.twoFactorEnabled ? (
                            <Pill dot tone="on">
                              2FA on
                            </Pill>
                          ) : u.mustEnrollTwoFactor ? (
                            <Pill dot tone="admin">
                              2FA required
                            </Pill>
                          ) : (
                            <Pill dot tone="warn">
                              2FA off
                            </Pill>
                          ))}
                        {u.role !== 'guest' && (
                          <span className="text-[13px] text-foreground/75">{plural(u.linkCount)}</span>
                        )}
                      </span>
                    </div>
                  </div>
                </TableCell>
                <TableCell className="hidden sm:table-cell">
                  <div className="grid justify-items-start gap-1">
                    <RolePill user={u} users={users} />
                  </div>
                </TableCell>
                <TableCell className="hidden sm:table-cell">
                  {u.role === 'guest' || u.deactivatedAt ? (
                    <span className="text-muted-foreground">—</span>
                  ) : u.twoFactorEnabled ? (
                    <Pill dot tone="on">
                      On
                    </Pill>
                  ) : u.mustEnrollTwoFactor ? (
                    <Pill dot tone="admin">
                      Required
                    </Pill>
                  ) : (
                    <Pill dot tone="warn">
                      Off
                    </Pill>
                  )}
                </TableCell>
                <TableCell className="hidden tabular-nums md:table-cell">
                  {u.role === 'guest' ? (
                    <span className="text-muted-foreground">—</span>
                  ) : (
                    u.linkCount.toLocaleString('en-US')
                  )}
                </TableCell>
                <TableCell className="hidden whitespace-nowrap text-muted-foreground lg:table-cell">
                  <LocalTime value={u.createdAt} dateOnly />
                </TableCell>
                <TableCell className="pr-4">
                  {u.id === myId ? (
                    <Button variant="ghost" size="icon-sm" className="size-9 text-muted-foreground hover:text-foreground" asChild>
                      <a aria-label="Your account settings" title="Your account settings" href="/dashboard/settings">
                        <Settings />
                      </a>
                    </Button>
                  ) : (
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          className="size-9 text-muted-foreground hover:text-foreground"
                          aria-label={`Actions for ${u.email}`}
                        >
                          <MoreHorizontal />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-60">
                        <DropdownMenuGroup>
                          <DropdownMenuItem onSelect={() => setEditingUser(u)}>
                            <Pencil /> Edit name & email
                          </DropdownMenuItem>
                          {u.role === 'guest' && (
                            <DropdownMenuItem onSelect={() => setAccessFor(u)}>
                              <Eye /> Change access
                            </DropdownMenuItem>
                          )}
                          {u.linkCount > 0 && (
                            <DropdownMenuItem onSelect={() => takeOver(u.id, u.email, u.linkCount)}>
                              <ArrowRightLeft /> Take over {plural(u.linkCount)}
                            </DropdownMenuItem>
                          )}
                          {!u.deactivatedAt && u.role !== 'guest' && (
                            <DropdownMenuItem onSelect={() => toggleRole(u.id, u.email, u.role)}>
                              {u.role === 'admin' ? (
                                <>
                                  <ShieldMinus /> Revoke admin
                                </>
                              ) : (
                                <>
                                  <ShieldPlus /> Make admin
                                </>
                              )}
                            </DropdownMenuItem>
                          )}
                        </DropdownMenuGroup>
                        {!u.deactivatedAt && (
                          <>
                            <DropdownMenuSeparator />
                            <DropdownMenuGroup>
                              {u.role === 'user' && !u.twoFactorEnabled && (
                                <DropdownMenuItem onSelect={() => toggleRequireTwoFactor(u)}>
                                  <ShieldCheck />
                                  {u.mustEnrollTwoFactor ? 'Cancel 2FA requirement' : 'Require 2FA on next login'}
                                </DropdownMenuItem>
                              )}
                              {u.role !== 'guest' && u.twoFactorEnabled && (
                                <DropdownMenuItem onSelect={() => resetTwoFactor(u)}>
                                  <ShieldOff /> Reset 2FA
                                </DropdownMenuItem>
                              )}
                              <DropdownMenuItem onSelect={() => setResetPasswordFor(u)}>
                                <KeyRound /> Reset password
                              </DropdownMenuItem>
                              <DropdownMenuItem onSelect={() => signOutSessions(u)}>
                                <LogOut /> Sign out all sessions
                                {u.sessionCount > 0 && (
                                  <span className="ml-auto text-xs tabular-nums text-muted-foreground">
                                    {u.sessionCount}
                                  </span>
                                )}
                              </DropdownMenuItem>
                            </DropdownMenuGroup>
                          </>
                        )}
                        <DropdownMenuSeparator />
                        <DropdownMenuGroup>
                          {u.deactivatedAt ? (
                            <DropdownMenuItem onSelect={() => reactivate(u.id)}>
                              <UserCheck /> Reactivate
                            </DropdownMenuItem>
                          ) : (
                            u.role === 'admin' && (
                              <DropdownMenuItem onSelect={() => deactivate(u.id, u.email)}>
                                <UserX /> Deactivate
                              </DropdownMenuItem>
                            )
                          )}
                          {(u.role !== 'admin' || u.deactivatedAt) && (
                            <DropdownMenuItem
                              variant="destructive"
                              onSelect={() => remove(u.id, u.email, u.linkCount)}
                            >
                              <Trash2 /> Delete account
                            </DropdownMenuItem>
                          )}
                        </DropdownMenuGroup>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      {confirmDialog}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add a team member</DialogTitle>
            <DialogDescription>
              They can change their password after signing in. Share these credentials securely.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={add} className="grid gap-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="grid gap-2">
                <Label htmlFor="member-name">Name</Label>
                <Input id="member-name" value={name} onChange={(e) => setName(e.target.value)} required />
              </div>
              <UsernameField id="member-username" value={username} onChange={setUsername} />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="member-email">Email</Label>
              <Input id="member-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="member-password">Temporary password</Label>
              <PasswordInput
                id="member-password"
                minLength={12}
                maxLength={128}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
              <p className="text-xs text-muted-foreground">
                At least 12 characters. They’re asked to change it at first sign-in.
              </p>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={loading}>
                {loading ? 'Creating…' : 'Create account'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <GuestDialog open={guestOpen} onOpenChange={setGuestOpen} owners={owners} onSaved={() => router.invalidate()} />
      <GuestDialog
        open={Boolean(accessFor)}
        onOpenChange={(next) => {
          if (!next) setAccessFor(null)
        }}
        owners={owners}
        guest={accessFor}
        onSaved={() => router.invalidate()}
      />
      <EditUserDialog
        user={editingUser}
        onOpenChange={(next) => {
          if (!next) setEditingUser(null)
        }}
        onSaved={() => router.invalidate()}
      />
      <ResetPasswordDialog
        user={resetPasswordFor}
        onOpenChange={(next) => {
          if (!next) setResetPasswordFor(null)
        }}
        onSaved={() => router.invalidate()}
      />
    </div>
  )
}

const PILL_TONES = {
  admin: 'bg-accent text-accent-foreground ring-primary/20',
  on: 'bg-transparent px-0 text-emerald-700 ring-0 dark:text-emerald-300',
  neutral: 'bg-muted text-muted-foreground ring-border',
  off: 'bg-foreground/10 font-semibold text-foreground/80 ring-foreground/20',
  warn: 'bg-amber-500/10 text-amber-800 ring-amber-600/25 dark:text-amber-200 dark:ring-amber-300/25',
}

function Pill({
  on,
  dot,
  tone,
  title,
  children,
}: {
  on?: boolean
  dot?: boolean
  tone?: keyof typeof PILL_TONES
  title?: string
  children: React.ReactNode
}) {
  return (
    <span
      title={title}
      className={cn(
        'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset',
        PILL_TONES[tone ?? (on ? 'on' : 'neutral')],
      )}
    >
      {dot && <span aria-hidden className="size-1.5 rounded-full bg-current opacity-80" />}
      {children}
    </span>
  )
}

function RolePill({ user: u, users }: { user: UserRow; users: UserRow[] }) {
  if (u.role === 'admin') return <span className="font-medium text-foreground">Admin</span>
  if (u.role === 'guest') {
    const n = u.guestOwnerIds.length
    return (
      <span className="inline-grid justify-items-start gap-0.5" title={guestAccessLabel(u, users)}>
        <span className="font-medium text-foreground">Guest</span>
        <span className="whitespace-nowrap text-[13px] text-foreground/75">
          Sees {n} account{n === 1 ? '' : 's'}
        </span>
      </span>
    )
  }
  return <span className="text-foreground/80">Member</span>
}

function UsernameField({ id, value, onChange }: { id: string; value: string; onChange: (value: string) => void }) {
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>
        Username <span className="font-normal text-muted-foreground">(optional)</span>
      </Label>
      <Input
        id={id}
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        minLength={3}
        maxLength={30}
        pattern="[A-Za-z0-9_.]+"
        title="Letters, numbers, underscores and dots"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  )
}

function guestAccessLabel(guest: UserRow, users: UserRow[]) {
  const emails = users.filter((u) => guest.guestOwnerIds.includes(u.id)).map((u) => u.email)
  return emails.length ? `Can view links of ${emails.join(', ')}` : 'Can view nothing yet'
}

/** Creates a guest, or with `guest` set, edits which accounts it can view. */
function GuestDialog({
  open,
  onOpenChange,
  owners,
  guest,
  onSaved,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  owners: UserRow[]
  guest?: UserRow | null
  onSaved: () => void
}) {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [ownerIds, setOwnerIds] = useState<Set<string>>(new Set())
  const [find, setFind] = useState('')
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!open) return
    setName('')
    setEmail('')
    setUsername('')
    setPassword('')
    setOwnerIds(new Set(guest?.guestOwnerIds ?? []))
  }, [open, guest])

  function toggle(id: string) {
    const next = new Set(ownerIds)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    setOwnerIds(next)
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    try {
      if (guest) {
        await setGuestAccess({ data: { id: guest.id, ownerIds: [...ownerIds] } })
        toast.success('Guest access updated')
      } else {
        await createGuest({ data: { name, email, username, password, ownerIds: [...ownerIds] } })
        toast.success(`Guest account created for ${email}`)
      }
      onOpenChange(false)
      onSaved()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save guest')
    } finally {
      setLoading(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{guest ? `Access for ${guest.email}` : 'Add a guest'}</DialogTitle>
          <DialogDescription>
            Guests see the links and click charts of the accounts you pick, but never visitor IPs or devices. They can’t
            change anything.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-4">
          {!guest && (
            <>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="grid gap-2">
                  <Label htmlFor="guest-name">Name</Label>
                  <Input id="guest-name" value={name} onChange={(e) => setName(e.target.value)} required />
                </div>
                <UsernameField id="guest-username" value={username} onChange={setUsername} />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="guest-email">Email</Label>
                <Input
                  id="guest-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="guest-password">Password</Label>
                <PasswordInput
                  id="guest-password"
                  minLength={12}
                  maxLength={128}
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
                <p className="text-xs text-muted-foreground">At least 12 characters.</p>
                <p className="text-sm text-amber-800 dark:text-amber-200">
                  Guests can’t change this password. Share it privately.
                </p>
              </div>
            </>
          )}
          <div className="grid gap-2">
            <div className="flex items-baseline justify-between gap-3">
              <Label>Accounts this guest can view</Label>
              <span className="text-[13px] text-muted-foreground tabular-nums">
                {ownerIds.size} of {owners.length} selected
              </span>
            </div>
            {owners.length > 5 && (
              <Input
                type="search"
                aria-label="Search accounts"
                placeholder="Search accounts"
                value={find}
                onChange={(e) => setFind(e.target.value)}
              />
            )}
            <div
              className={cn(
                'max-h-[17.75rem] divide-y overflow-y-auto rounded-lg border [scrollbar-gutter:stable]',
                owners.length > 5 && 'pb-6 [mask-image:linear-gradient(to_bottom,black_calc(100%-2.5rem),transparent)]',
              )}
            >
              {owners
                .filter((o) => !find.trim() || `${o.name} ${o.email}`.toLowerCase().includes(find.trim().toLowerCase()))
                .sort((a, b) => Number(Boolean(a.deactivatedAt)) - Number(Boolean(b.deactivatedAt)))
                .map((owner) => (
                  <label
                    key={owner.id}
                    className={cn(
                      'flex h-14 cursor-pointer items-center gap-3 px-3 text-sm transition-colors hover:bg-muted/40',
                      owner.deactivatedAt && 'opacity-60',
                    )}
                  >
                    <Checkbox checked={ownerIds.has(owner.id)} onCheckedChange={() => toggle(owner.id)} />
                    <span className="grid min-w-0 flex-1">
                      <span className="truncate font-medium">{owner.name}</span>
                      <span className="truncate text-sm text-muted-foreground">{owner.email}</span>
                    </span>
                    <span className="shrink-0 text-xs text-muted-foreground">{plural(owner.linkCount)}</span>
                  </label>
                ))}
            </div>
          </div>
          <DialogFooter className="sticky -bottom-6 -mx-6 -mb-6 border-t bg-background px-6 py-4">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={loading}>
              {loading ? 'Saving…' : guest ? 'Save access' : 'Create guest'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function EditUserDialog({
  user: target,
  onOpenChange,
  onSaved,
}: {
  user: UserRow | null
  onOpenChange: (open: boolean) => void
  onSaved: () => void
}) {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [username, setUsername] = useState('')
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!target) return
    setName(target.name)
    setEmail(target.email)
    setUsername(target.username ?? '')
  }, [target])

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!target) return
    setLoading(true)
    try {
      const { emailChanged } = await updateUser({
        data: { id: target.id, name, email, username },
      })
      toast.success(emailChanged ? 'User updated and signed out to re-verify email' : 'User updated')
      onOpenChange(false)
      onSaved()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to update user')
    } finally {
      setLoading(false)
    }
  }

  return (
    <Dialog open={Boolean(target)} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit user</DialogTitle>
          <DialogDescription>
            Update this account’s name, email address, or username. Changing their email signs them out everywhere.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-2">
              <Label htmlFor="edit-user-name">Name</Label>
              <Input id="edit-user-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={100} required />
            </div>
            <UsernameField id="edit-user-username" value={username} onChange={setUsername} />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="edit-user-email">Email</Label>
            <Input
              id="edit-user-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              maxLength={320}
              required
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={loading}>
              {loading ? 'Saving…' : 'Save changes'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function ResetPasswordDialog({
  user: target,
  onOpenChange,
  onSaved,
}: {
  user: UserRow | null
  onOpenChange: (open: boolean) => void
  onSaved: () => void
}) {
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (target) setPassword('')
  }, [target])

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!target) return
    setLoading(true)
    try {
      await forcePasswordReset({ data: { id: target.id, password } })
      toast.success(
        target.role === 'guest'
          ? 'Guest password updated and all sessions ended'
          : 'Temporary password set; user signed out and must change it on next login',
      )
      onOpenChange(false)
      onSaved()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to reset password')
    } finally {
      setLoading(false)
    }
  }

  return (
    <Dialog open={Boolean(target)} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Reset password for {target?.email}</DialogTitle>
          <DialogDescription>
            {target?.role === 'guest'
              ? 'All active sessions will be signed out immediately. Share the new password privately.'
              : 'All active sessions will be signed out immediately, and they will be required to choose a new password on next sign-in.'}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-4">
          <div className="grid gap-2">
            <Label htmlFor="reset-user-password">
              {target?.role === 'guest' ? 'New password' : 'Temporary password'}
            </Label>
            <PasswordInput
              id="reset-user-password"
              minLength={12}
              maxLength={128}
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              autoFocus
            />
            <p className="text-xs text-muted-foreground">At least 12 characters.</p>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={loading}>
              {loading ? 'Resetting…' : 'Reset password'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
