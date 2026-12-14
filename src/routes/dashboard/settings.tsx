import { UserRound, ShieldCheck, Monitor, Blocks, KeyRound, Activity } from 'lucide-react'
import { NativeSelect } from '~/components/ui/native-select'
import { createFileRoute, useRouter } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { AlertTriangle, Check, ChevronRight, Copy, Download, Eye, LogOut, Plus, Trash2, Unplug } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { authClient } from '~/lib/auth-client'
import { createApiKey, deleteApiKey } from '~/lib/links'
import { changeMyPassword, getSettingsData, revokeOtherSessions, revokeSession } from '~/lib/settings'
import { disconnectApp } from '~/lib/connected-apps'
import { API_SCOPES, API_SCOPE_DESCRIPTIONS, type ApiScope } from '~/lib/api-scopes'
import { Button } from '~/components/ui/button'
import { Input } from '~/components/ui/input'
import { PasswordInput } from '~/components/password-input'
import { Label } from '~/components/ui/label'
import { Checkbox } from '~/components/ui/checkbox'
import { Segmented } from '~/components/ui/segmented'
import { Select } from '~/components/ui/select'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '~/components/ui/dialog'
import { LocalTime, RelativeTime } from '~/components/local-time'
import { PageHeader } from '~/components/page-header'
import { useConfirm } from '~/components/confirm-dialog'
import { cn } from '~/lib/utils'

export const Route = createFileRoute('/dashboard/settings')({
  loader: () => getSettingsData(),
  component: SettingsPage,
})

type Ask = ReturnType<typeof useConfirm>[0]

const SECTIONS = [
  { icon: UserRound, id: 'account', label: 'Account', short: 'Account' },
  { icon: ShieldCheck, id: 'security', label: 'Security', short: 'Security' },
  { icon: Monitor, id: 'sessions', label: 'Sessions', short: 'Sessions' },
  { icon: Blocks, id: 'apps', label: 'Connected apps', short: 'Apps' },
  { icon: KeyRound, id: 'keys', label: 'API keys', short: 'Keys' },
  { icon: Activity, id: 'activity', label: 'Activity', short: 'Activity' },
] as const

/** Which settings section is in view, for the side navigation. */
function useActiveSection() {
  const [active, setActive] = useState<string>(SECTIONS[0].id)
  useEffect(() => {
    // The last section whose top has passed a line 40% down the viewport; at the very bottom, the last section.
    function update() {
      const line = window.innerHeight * 0.55
      const atBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4
      let current: string = SECTIONS[0].id
      for (const s of SECTIONS) {
        const el = document.getElementById(s.id)
        if (el && el.getBoundingClientRect().top <= line) current = s.id
      }
      setActive(window.scrollY < 40 ? SECTIONS[0].id : atBottom ? SECTIONS[SECTIONS.length - 1].id : current)
    }
    update()
    window.addEventListener('scroll', update, { passive: true })
    window.addEventListener('resize', update)
    return () => {
      window.removeEventListener('scroll', update)
      window.removeEventListener('resize', update)
    }
  }, [])
  return active
}

function SettingsPage() {
  const router = useRouter()
  const { user } = Route.useRouteContext()
  const activeSection = useActiveSection()
  const { guest, mustChangePassword, twoFactorRequired, keys, securityEvents } = Route.useLoaderData()
  // Things that need a look, shown beside their section in the navigation.
  const expiring = keys.filter((k) => new Date(k.expiresAt).getTime() - Date.now() < 7 * 86_400_000).length
  const failed = securityEvents.filter((e) => e.action.endsWith('.failed')).length
  const attention: Partial<Record<string, string>> = {
    ...(expiring ? { keys: `${expiring} ${expiring === 1 ? 'key' : 'keys'} expiring` } : {}),
    ...(failed ? { activity: `${failed} failed sign-in${failed === 1 ? '' : 's'}` } : {}),
  }
  const [ask, confirmDialog] = useConfirm()

  // Once the last requirement is met the rest of the app opens up; until then
  // the dashboard guard would just send the user back here.
  function completed(requirement: 'password' | 'twoFactor') {
    const remaining = requirement === 'password' ? twoFactorRequired : mustChangePassword
    const wasRequired = requirement === 'password' ? mustChangePassword : twoFactorRequired
    if (wasRequired && !remaining) router.navigate({ to: '/dashboard' })
    else router.invalidate()
  }

  if (guest) {
    return (
      <div className="mx-auto grid max-w-2xl gap-6">
        <PageHeader title="Settings" />
        <div className="flex items-start gap-3 rounded-xl border bg-card p-5">
          <Eye aria-hidden className="mt-0.5 size-5 shrink-0 text-muted-foreground" />
          <div className="grid gap-1">
            <h2 className="font-medium">You’re using a read-only guest account</h2>
            <p className="text-sm text-muted-foreground">
              An administrator manages its password and security. Ask them if you need to change anything.
            </p>
            <a
              href="/dashboard"
              className="mt-2 w-fit text-sm font-medium text-primary underline-offset-4 hover:underline"
            >
              Back to links
            </a>
          </div>
        </div>
      </div>
    )
  }

  const blocked = mustChangePassword || twoFactorRequired

  return (
    <div className="grid gap-8">
      {blocked ? (
        <div className="mx-auto grid w-full max-w-xl gap-6">
          <PageHeader title="Secure your account" description="Two quick steps, then the rest of Linkify opens up." />
          <SetupChecklist password={mustChangePassword} twoFactor={twoFactorRequired} />
        </div>
      ) : (
        <PageHeader
          title="Settings"
          description={
            <span className="wrap-anywhere">
              {user.name} · {user.email}
            </span>
          }
        />
      )}
      {blocked ? (
        <div className="mx-auto grid w-full max-w-xl gap-10">
          {mustChangePassword ? (
            <Section id="account" title="Step 1: Choose your own password">
              <PasswordRow required onChanged={() => completed('password')} />
            </Section>
          ) : (
            <Section id="security" title="Step 2: Turn on two-factor authentication">
              <TwoFactorRow required onEnabled={() => completed('twoFactor')} ask={ask} />
            </Section>
          )}
        </div>
      ) : (
        <>
          <div className="sticky top-13 z-20 -mx-4 -mt-4 flex items-center gap-2 border-b bg-background/95 px-4 py-2 backdrop-blur lg:hidden">
            <label htmlFor="section-picker" className="text-xs font-medium text-muted-foreground">
              Section
            </label>
            <Select
              id="section-picker"
              value={activeSection}
              onChange={(e) =>
                document.getElementById(e.target.value)?.scrollIntoView({
                  behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
                })
              }
              className="min-w-0 flex-1 [&_select]:bg-card [&_select]:font-medium"
            >
              {SECTIONS.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </Select>
          </div>
          {Object.keys(attention).length > 0 && (
            <ul aria-label="Needs attention" className="-mt-4 flex flex-wrap gap-2 lg:hidden">
              {(['activity', 'keys'] as const)
                .filter((id) => attention[id])
                .map((id) => (
                  <li key={id}>
                    <a
                      href={`#${id}`}
                      className="flex h-9 items-center gap-1.5 rounded-md bg-amber-500/10 px-2.5 text-[13px] font-medium text-amber-800 dark:text-amber-200"
                    >
                      <span aria-hidden className="size-1.5 rounded-full bg-amber-500" />
                      {attention[id]}
                    </a>
                  </li>
                ))}
            </ul>
          )}
          <div className="grid gap-10 lg:grid-cols-[13rem_minmax(0,1fr)]">
            <nav aria-label="Settings sections" className="hidden lg:block">
              <ul className="sticky top-20 flex flex-col gap-0.5 text-sm">
                <li className="mb-1.5 px-2.5 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                  On this page
                </li>
                {SECTIONS.map((s) => (
                  <li key={s.id}>
                    <a
                      href={`#${s.id}`}
                      aria-current={activeSection === s.id ? 'location' : undefined}
                      className="block rounded-md px-2.5 py-1.5 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground aria-[current]:bg-accent aria-[current]:font-medium aria-[current]:text-foreground"
                    >
                      <span className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-2">
                          <s.icon className="size-3.5" aria-hidden />
                          {s.label}
                        </span>
                        {attention[s.id] && (
                          <span className="flex items-center gap-1 text-[11px] font-medium text-amber-700 dark:text-amber-300">
                            <span aria-hidden className="size-1.5 rounded-full bg-amber-500" />
                            {attention[s.id]}
                          </span>
                        )}
                      </span>
                    </a>
                  </li>
                ))}
              </ul>
            </nav>
            <div className="grid min-w-0 gap-8 sm:gap-10">
              <Section id="account" title="Account">
                <UsernameRow />
                <PasswordRow required={mustChangePassword} onChanged={() => completed('password')} />
              </Section>
              <Section id="security" title="Security">
                <TwoFactorRow required={twoFactorRequired} onEnabled={() => completed('twoFactor')} ask={ask} />
                <PasskeysRow ask={ask} />
              </Section>
              <Section id="sessions" title="Sessions">
                <SessionsRow ask={ask} />
              </Section>
              <Section id="apps" title="Connected apps">
                <ConnectedAppsRow ask={ask} />
              </Section>
              <Section id="keys" title="API keys">
                <ApiKeysRow ask={ask} />
              </Section>
              <Section id="activity" title="Activity">
                <ActivityRow />
              </Section>
            </div>
          </div>
        </>
      )}
      {confirmDialog}
    </div>
  )
}

/** The two things an admin must do before the app opens up, in order. */
function SetupChecklist({ password, twoFactor }: { password: boolean; twoFactor: boolean }) {
  const current = password ? 0 : 1
  const steps = [
    { done: !password, href: '#password', text: 'Replace your temporary password' },
    { done: !twoFactor, href: '#two-factor', text: 'Turn on two-factor authentication' },
  ]
  return (
    <section aria-label="Progress" className="grid max-w-xl gap-3 rounded-xl border bg-card p-5">
      <ol className="grid gap-2 text-sm">
        {steps.map((step, i) => (
          <li key={step.href} className="flex items-center gap-3">
            <span
              aria-hidden
              className={cn(
                'grid size-6 shrink-0 place-items-center rounded-full text-xs font-semibold tabular-nums',
                step.done
                  ? 'bg-emerald-600 text-white'
                  : current === i
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-muted text-muted-foreground',
              )}
            >
              {step.done ? <Check className="size-3.5" /> : i + 1}
            </span>
            <span className={cn(step.done ? 'line-through opacity-70' : current === i ? 'font-medium' : 'opacity-80')}>
              {step.text}
            </span>
          </li>
        ))}
      </ol>
    </section>
  )
}

/** A titled group of settings; with `split`, each setting gets its own card. */
function Section({ id, title, split, children }: { id: string; title: string; split?: boolean; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="flex scroll-mt-36 flex-col gap-3 lg:scroll-mt-20">
      <h2 id={`${id}-title`} className="text-base font-semibold tracking-tight text-foreground">
        {title}
      </h2>
      {split ? (
        <div className="flex flex-col gap-4 [&>*]:rounded-xl [&>*]:border [&>*]:bg-card [&>*]:text-card-foreground [&>*]:shadow-2xs">
          {children}
        </div>
      ) : (
        <div className="divide-y rounded-xl border bg-card text-card-foreground shadow-2xs">{children}</div>
      )}
    </section>
  )
}

/** One setting: what it is on the left, its state or main action on the right, details below. */
function Row({
  id,
  title,
  hideTitle,
  badge,
  description,
  aside,
  children,
}: {
  badge?: ReactNode
  id?: string
  title: string
  /** The section heading already names it (forced onboarding). */
  hideTitle?: boolean
  description?: ReactNode
  aside?: ReactNode
  children?: ReactNode
}) {
  return (
    <div id={id} className="grid scroll-mt-24 grid-cols-[minmax(0,1fr)] gap-3 px-4 py-4 sm:gap-4 sm:px-6 sm:py-5">
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="grid min-w-0 max-w-prose flex-1 basis-64 gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className={cn('text-base font-semibold tracking-tight', hideTitle && 'sr-only')}>{title}</h3>
            {badge}
          </div>
          {description && <p className="text-pretty text-sm text-muted-foreground">{description}</p>}
        </div>
        {aside && <div className="flex shrink-0 flex-wrap items-center gap-2">{aside}</div>}
      </div>
      {children}
    </div>
  )
}

function List({ empty, children }: { empty: string; children: ReactNode[] }) {
  if (children.length === 0) return <p className="text-sm text-muted-foreground">{empty}</p>
  return (
    <ul className="-mx-4 -mb-4 divide-y sm:-mb-5 border-t bg-muted/50 sm:-mx-6 dark:bg-muted/30 [&>li]:pl-8 [&>li]:pr-4 sm:[&>li]:pl-10 sm:[&>li]:pr-6">
      {children}
    </ul>
  )
}

function Item({
  title,
  meta,
  metaClassName,
  children,
}: {
  title: ReactNode
  meta: ReactNode
  metaClassName?: string
  children?: ReactNode
}) {
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-0.5 py-3">
      <div className="flex min-w-0 items-center gap-2 text-sm">{title}</div>
      {children && <div className="sm:row-span-2">{children}</div>}
      <div
        className={cn(
          'col-span-2 grid gap-0.5 text-sm text-foreground/70 sm:flex sm:flex-wrap sm:gap-x-3 sm:[&>*+*]:border-l sm:[&>*+*]:pl-3',
          children && 'sm:col-span-1',
          metaClassName,
        )}
      >
        {meta}
      </div>
    </li>
  )
}

/** Row action: icon-only on phones (44px target), icon plus a verb from sm up. */
function RemoveButton({
  label,
  text,
  icon: Icon = Trash2,
  onClick,
}: {
  label: string
  text: string
  icon?: LucideIcon
  onClick: () => void
}) {
  return (
    <Button
      variant="outline"
      className="h-11 shrink-0 bg-card px-3 text-foreground/80 hover:border-destructive/40 hover:text-destructive sm:h-9"
      title={label}
      aria-label={label}
      onClick={onClick}
    >
      <Icon />
      <span>{text}</span>
    </Button>
  )
}

function StatusPill({ on, children }: { on: boolean; children: ReactNode }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium',
        on ? 'px-0 text-emerald-800 dark:text-emerald-300' : 'bg-muted text-muted-foreground',
      )}
    >
      <span
        className={cn('size-1.5 rounded-full', on ? 'bg-emerald-600 dark:bg-emerald-400' : 'bg-muted-foreground/50')}
        aria-hidden
      />
      {children}
    </span>
  )
}

function CopyButton({ value, label = 'Copy', className }: { value: string; label?: string; className?: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      className={className}
      onClick={async () => {
        await navigator.clipboard.writeText(value)
        setCopied(true)
        setTimeout(() => setCopied(false), 1600)
      }}
    >
      {copied ? <Check /> : <Copy />} <span>{copied ? 'Copied' : label}</span>
    </Button>
  )
}

/** "Chrome on macOS" from a user-agent string; good enough to tell your own devices apart. */
function describeAgent(ua: string | null) {
  if (!ua) return 'Unknown device'
  const browser = /Edg\//.test(ua)
    ? 'Edge'
    : /OPR\//.test(ua)
      ? 'Opera'
      : /Firefox\//.test(ua)
        ? 'Firefox'
        : /Chrome\//.test(ua)
          ? 'Chrome'
          : /Safari\//.test(ua)
            ? 'Safari'
            : null
  const os = /iPhone|iPad/.test(ua)
    ? 'iOS'
    : /Android/.test(ua)
      ? 'Android'
      : /Mac OS X/.test(ua)
        ? 'macOS'
        : /Windows/.test(ua)
          ? 'Windows'
          : /Linux/.test(ua)
            ? 'Linux'
            : null
  if (browser && os) return `${browser} on ${os}`
  return browser ?? os ?? ua.slice(0, 40)
}

function UsernameRow() {
  const router = useRouter()
  const { username: current } = Route.useLoaderData()
  const [username, setUsername] = useState(current ?? '')
  const [loading, setLoading] = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    const { error } = await authClient.updateUser({ username: username.trim(), displayUsername: username.trim() })
    setLoading(false)
    if (error) return toast.error(error.message ?? 'Could not save the username')
    toast.success('Username saved')
    router.invalidate()
  }

  return (
    <Row
      title="Username"
      description="You can sign in with this instead of your email. Letters, numbers, underscores, and dots."
    >
      <form onSubmit={submit} className="flex gap-2">
        <Input
          className="max-w-sm"
          aria-label="Username"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          minLength={3}
          maxLength={30}
          pattern="[A-Za-z0-9_.]+"
          placeholder={current ? 'Enter a username' : 'No username set'}
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          required
        />
        <Button
          type="submit"
          variant="outline"
          disabled={loading || !username.trim() || username.trim() === (current ?? '')}
        >
          {loading ? 'Saving…' : 'Save'}
        </Button>
      </form>
    </Row>
  )
}

function PasswordRow({ required, onChanged }: { required: boolean; onChanged: () => void }) {
  const [open, setOpen] = useState(required)
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [loading, setLoading] = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    try {
      await changeMyPassword({ data: { currentPassword, newPassword } })
      setCurrentPassword('')
      setNewPassword('')
      setOpen(required)
      toast.success('Password changed. Your other sessions were signed out.')
      onChanged()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not change the password')
    } finally {
      setLoading(false)
    }
  }

  return (
    <Row
      id="password"
      title="Password"
      hideTitle={required}
      description={required ? undefined : 'Changing it signs you out everywhere else.'}
      aside={
        !open && (
          <Button variant="outline" onClick={() => setOpen(true)}>
            Change password
          </Button>
        )
      }
    >
      {open && (
        <form onSubmit={submit} className={cn('grid gap-3', !required && 'max-w-sm')}>
          <div className="grid gap-2">
            <Label htmlFor="current-password">{required ? 'Temporary password' : 'Current password'}</Label>
            <PasswordInput
              id="current-password"
              autoComplete="current-password"
              maxLength={128}
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              required
              autoFocus={!required}
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="new-password">New password</Label>
            <PasswordInput
              id="new-password"
              autoComplete="new-password"
              minLength={12}
              maxLength={128}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              required
              aria-describedby="new-password-hint"
            />
            <p id="new-password-hint" className="text-xs text-muted-foreground">
              {newPassword.length > 0 && newPassword.length < 12
                ? `${12 - newPassword.length} more characters needed`
                : 'At least 12 characters.'}
            </p>
          </div>
          <div className="flex gap-2">
            <Button type="submit" className={cn(required && 'h-10 w-full')} disabled={loading}>
              {loading ? 'Changing…' : 'Change password'}
            </Button>
            {!required && (
              <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
                Cancel
              </Button>
            )}
          </div>
        </form>
      )}
    </Row>
  )
}

// ---------- Two-factor ----------

function TwoFactorRow({ required, onEnabled, ask }: { required: boolean; onEnabled: () => void; ask: Ask }) {
  const { twoFactorEnabled } = Route.useLoaderData()
  const [enabled, setEnabled] = useState(twoFactorEnabled)
  const [starting, setStarting] = useState(required)
  const [password, setPassword] = useState('')
  const [totpURI, setTotpURI] = useState<string | null>(null)
  const [backupCodes, setBackupCodes] = useState<string[]>([])
  const [code, setCode] = useState('')
  const [loading, setLoading] = useState(false)
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    if (!totpURI) {
      setQrDataUrl(null)
      return
    }
    import('qrcode')
      .then(({ default: QRCode }) => QRCode.toDataURL(totpURI, { width: 176, margin: 1, errorCorrectionLevel: 'M' }))
      .then((url) => {
        if (active) setQrDataUrl(url)
      })
      .catch(() => {
        if (active) toast.error('Could not draw the QR code. Use the setup key instead.')
      })
    return () => {
      active = false
    }
  }, [totpURI])

  async function enable(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    const { data, error } = await authClient.twoFactor.enable({ password })
    setLoading(false)
    if (error) return toast.error(error.message ?? 'Could not start two-factor setup')
    if (data?.method !== 'totp') return toast.error('Authenticator setup is unavailable')
    setTotpURI(data?.totpURI ?? null)
    setBackupCodes(data?.backupCodes ?? [])
  }

  async function verify(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    const { error } = await authClient.twoFactor.verifyTotp({ code })
    setLoading(false)
    if (error) return toast.error('That code didn’t match. Enter the one your app shows right now.')
    toast.success('Two-factor authentication is on')
    setEnabled(true)
    setTotpURI(null)
    setBackupCodes([])
    setPassword('')
    setCode('')
    onEnabled()
  }

  async function disable() {
    const pwd = await ask({
      title: 'Turn off two-factor authentication?',
      description: 'Anyone with your password could then sign in. Enter your password to confirm.',
      action: 'Turn off',
      destructive: true,
      field: { label: 'Password', type: 'password', required: true, autoComplete: 'current-password' },
    })
    if (!pwd) return
    const { error } = await authClient.twoFactor.disable({ password: pwd })
    if (error) return toast.error(error.message ?? 'Could not turn off two-factor authentication')
    toast.success('Two-factor authentication is off')
    setEnabled(false)
  }

  const secret = totpURI ? new URL(totpURI).searchParams.get('secret') : null

  return (
    <Row
      id="two-factor"
      title="Two-factor authentication"
      description="After your password, also ask for a 6-digit code from an authenticator app."
      badge={<StatusPill on={enabled}>{enabled ? 'On' : 'Off'}</StatusPill>}
      aside={
        <>
          {enabled && (
            <Button variant="outline" onClick={disable}>
              Turn off
            </Button>
          )}
          {!enabled && !starting && (
            <Button variant="outline" onClick={() => setStarting(true)}>
              Set up
            </Button>
          )}
        </>
      }
    >
      {!enabled &&
        starting &&
        (totpURI ? (
          <form onSubmit={verify} className="grid gap-5">
            <div className="grid gap-5 sm:grid-cols-[auto_minmax(0,1fr)] sm:items-start">
              {qrDataUrl ? (
                <img
                  src={qrDataUrl}
                  alt="QR code for your authenticator app"
                  width={176}
                  height={176}
                  className="rounded-lg border bg-white p-2"
                />
              ) : (
                <div className="size-44 rounded-lg bg-muted" />
              )}
              <div className="grid gap-2 text-sm">
                <p className="font-medium">Scan this with your authenticator app</p>
                <p className="text-muted-foreground">
                  1Password, Google Authenticator, and most password managers work.
                </p>
                {secret && (
                  <p className="text-muted-foreground">
                    Can’t scan? Enter this key instead:{' '}
                    <code className="break-all font-mono text-foreground">{secret}</code>
                  </p>
                )}
              </div>
            </div>
            {backupCodes.length > 0 && <BackupCodes codes={backupCodes} />}
            <div className="grid max-w-xs gap-2">
              <Label htmlFor="totp-code">Code from the app</Label>
              <div className="flex gap-2">
                <Input
                  id="totp-code"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  className="font-mono tracking-[0.3em]"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  required
                />
                <Button type="submit" disabled={loading}>
                  {loading ? 'Checking…' : 'Turn on'}
                </Button>
              </div>
            </div>
          </form>
        ) : (
          <form onSubmit={enable} className="grid max-w-sm gap-2">
            <Label htmlFor="twofa-password">
              {required ? 'Enter the password you just chose' : 'Enter your password to start'}
            </Label>
            <div className="flex gap-2">
              <Input
                id="twofa-password"
                type="password"
                maxLength={128}
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
              <Button type="submit" disabled={loading}>
                {loading ? 'Starting…' : 'Continue'}
              </Button>
            </div>
          </form>
        ))}
    </Row>
  )
}

function BackupCodes({ codes }: { codes: string[] }) {
  const text = codes.join('\n')
  function download() {
    const url = URL.createObjectURL(
      new Blob([`Linkify backup codes\nEach code works once.\n\n${text}\n`], { type: 'text/plain' }),
    )
    const a = Object.assign(document.createElement('a'), { href: url, download: 'linkify-backup-codes.txt' })
    a.click()
    URL.revokeObjectURL(url)
  }
  return (
    <div className="grid gap-3 rounded-lg bg-muted p-4">
      <div className="grid gap-1 text-sm">
        <p className="font-medium">Save your backup codes</p>
        <p className="text-muted-foreground">
          If you lose your phone, each of these signs you in once. They won’t be shown again.
        </p>
      </div>
      <ul className="grid grid-cols-2 gap-x-6 gap-y-1 font-mono text-sm tabular-nums sm:grid-cols-4">
        {codes.map((c) => (
          <li key={c}>{c}</li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-2">
        <CopyButton value={text} label="Copy codes" className="bg-background" />
        <Button type="button" variant="outline" size="sm" className="bg-background" onClick={download}>
          <Download /> Download
        </Button>
      </div>
    </div>
  )
}

// ---------- Passkeys ----------

function PasskeysRow({ ask }: { ask: Ask }) {
  const router = useRouter()
  const { passkeys } = Route.useLoaderData()

  async function add() {
    const name = await ask({
      title: 'Add a passkey',
      description: 'Your browser will ask you to confirm with your fingerprint, face, device PIN, or security key.',
      action: 'Continue',
      field: { label: 'Name', placeholder: 'e.g. MacBook Touch ID' },
    })
    if (name === null) return
    const { error } = await authClient.passkey.addPasskey({ name: name.trim() || undefined })
    if (error) return toast.error(error.message ?? 'Could not add the passkey')
    toast.success('Passkey added')
    router.invalidate()
  }

  async function remove(id: string, name: string) {
    if (
      (await ask({
        title: `Remove the passkey “${name}”?`,
        description: 'You won’t be able to sign in with it any more.',
        action: 'Remove passkey',
        destructive: true,
      })) === null
    )
      return
    const { error } = await authClient.passkey.deletePasskey({ id })
    if (error) return toast.error(error.message ?? 'Could not remove the passkey')
    toast.success('Passkey removed')
    router.invalidate()
  }

  return (
    <Row
      title="Passkeys"
      description="Sign in with your fingerprint, face, or a security key instead of typing a password."
      aside={
        <Button variant="outline" onClick={add}>
          <Plus /> Add passkey
        </Button>
      }
    >
      <List empty="You haven’t added a passkey.">
        {passkeys.map((p) => (
          <Item
            key={p.id}
            title={<span className="truncate">{p.name ?? 'Passkey'}</span>}
            meta={
              p.createdAt ? (
                <span>
                  Added <LocalTime value={p.createdAt} dateOnly />
                </span>
              ) : (
                <span>Added date unknown</span>
              )
            }
          >
            <RemoveButton
              text="Remove"
              label={`Remove ${p.name ?? 'passkey'}`}
              onClick={() => remove(p.id, p.name ?? 'this passkey')}
            />
          </Item>
        ))}
      </List>
    </Row>
  )
}

function SessionsRow({ ask }: { ask: Ask }) {
  const router = useRouter()
  const { sessions } = Route.useLoaderData()

  async function revoke(id: string, device: string) {
    if (
      (await ask({
        title: `Sign out ${device}?`,
        description: 'That device will need to sign in again.',
        action: 'Sign out',
      })) === null
    )
      return
    await revokeSession({ data: { id } })
    toast.success(`Signed out ${device}`)
    router.invalidate()
  }

  async function revokeOthers() {
    const count = sessions.length - 1
    if (
      (await ask({
        title: `Sign out ${count} other ${count === 1 ? 'session' : 'sessions'}?`,
        description: 'You’ll stay signed in on this device.',
        action: 'Sign out others',
      })) === null
    )
      return
    await revokeOtherSessions()
    toast.success('Signed out your other sessions')
    router.invalidate()
  }

  return (
    <Row
      title="Where you’re signed in"
      hideTitle
      description="Sessions end after 24 hours without activity."
      aside={
        sessions.length > 1 && (
          <Button variant="outline" onClick={revokeOthers}>
            Sign out others
          </Button>
        )
      }
    >
      <List empty="No active sessions.">
        {sessions.map((session) => {
          const device = describeAgent(session.userAgent)
          return (
            <Item
              key={session.id}
              title={
                <>
                  <span className="truncate" title={session.userAgent ?? ''}>
                    {device}
                  </span>
                  {session.current && <StatusPill on>This device</StatusPill>}
                </>
              }
              meta={
                <>
                  <span className="font-mono">{session.ipAddress ?? 'Unknown IP'}</span>
                  <span>
                    Active <RelativeTime value={session.updatedAt} />
                  </span>
                </>
              }
            >
              {!session.current && (
                <RemoveButton
                  icon={LogOut}
                  text="Sign out"
                  label={`Sign out ${device}`}
                  onClick={() => revoke(session.id, device)}
                />
              )}
            </Item>
          )
        })}
      </List>
    </Row>
  )
}

// ---------- Connected apps ----------

const SHORT_SCOPES: Record<string, string> = {
  'links:read': 'view links',
  'links:write': 'change links',
  'stats:read': 'view analytics',
}
const scopeNames = (scopes: string[]) => {
  const names = scopes.map((s) => SHORT_SCOPES[s] ?? s)
  return names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : (names[0] ?? 'do nothing')
}

function ConnectedAppsRow({ ask }: { ask: Ask }) {
  const router = useRouter()
  const { apps, mcpUrl } = Route.useLoaderData()

  async function disconnect(id: string, name: string) {
    if (
      (await ask({
        title: `Disconnect ${name}?`,
        description: 'It loses access to your links right away. You can connect it again later.',
        action: 'Disconnect',
        destructive: true,
      })) === null
    )
      return
    await disconnectApp({ data: { id } })
    toast.success(`${name} disconnected`)
    router.invalidate()
  }

  return (
    <Row
      title="Connected apps"
      hideTitle
      description="AI assistants such as Claude or ChatGPT that can work with your links. To connect one, add this address as a custom connector in the assistant’s settings."
    >
      <div className="flex max-w-xl items-center gap-2 rounded-lg bg-muted py-1.5 pl-3 pr-1.5">
        <code className="min-w-0 flex-1 break-all font-mono text-[13px] sm:text-sm">{mcpUrl}</code>
        <CopyButton
          value={mcpUrl}
          className="shrink-0 bg-background max-sm:size-11 max-sm:px-0 max-sm:[&>span]:sr-only"
        />
      </div>
      <List empty="No apps connected yet.">
        {apps.map((app) => (
          <Item
            key={app.id}
            title={
              <span className="truncate">
                {app.name}
                {app.organizationId && ' · Organization'}
              </span>
            }
            meta={
              <>
                <span>Can {scopeNames(app.scopes)}</span>
                <span>
                  {app.lastUsedAt ? (
                    <>
                      Last used <RelativeTime value={app.lastUsedAt} />
                    </>
                  ) : (
                    'Never used'
                  )}
                </span>
              </>
            }
          >
            <RemoveButton
              icon={Unplug}
              text="Disconnect"
              label={`Disconnect ${app.name}`}
              onClick={() => disconnect(app.id, app.name)}
            />
          </Item>
        ))}
      </List>
    </Row>
  )
}

// ---------- API keys ----------

const EXPIRY_OPTIONS = [
  { value: 30, label: '30 days' },
  { value: 90, label: '90 days' },
  { value: 365, label: '1 year' },
]

function ApiKeysRow({ ask }: { ask: Ask }) {
  const router = useRouter()
  const { keys, workspaces } = Route.useLoaderData()
  const [organizationId, setOrg] = useState('')
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const [newKey, setNewKey] = useState<string | null>(null)
  const [expiresInDays, setExpiresInDays] = useState(90)
  const [scopes, setScopes] = useState<Set<ApiScope>>(new Set(API_SCOPES.filter((s) => !s.endsWith(':write'))))
  const [loading, setLoading] = useState(false)

  async function create(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    try {
      const row = await createApiKey({
        data: { name, organizationId: organizationId || undefined, expiresInDays, scopes: [...scopes] },
      })
      setNewKey(row.key)
      setName('')
      router.invalidate()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not create the key')
    } finally {
      setLoading(false)
    }
  }

  async function remove(id: string, keyName: string) {
    if (
      (await ask({
        title: 'Delete this API key?',
        description: (
          <>
            <span className="block font-medium text-foreground">{keyName}</span>Anything using it stops working
            immediately.
          </>
        ),
        action: 'Delete key',
        destructive: true,
      })) === null
    )
      return
    await deleteApiKey({ data: { id } })
    toast.success(`${keyName} deleted`)
    router.invalidate()
  }

  return (
    <Row
      title="API keys"
      hideTitle
      description="For scripts and other tools that work with your links."
      aside={
        <Button variant="outline" onClick={() => setOpen(true)}>
          <Plus /> New key
        </Button>
      }
    >
      <details className="text-sm text-muted-foreground">
        <summary className="flex w-fit list-none items-center gap-1.5 font-medium text-foreground [&::-webkit-details-marker]:hidden">
          <ChevronRight
            aria-hidden
            className="size-4 text-muted-foreground transition-transform [details[open]_&]:rotate-90"
          />
          How to use a key
        </summary>
        <p className="mt-2">
          Send it as <code className="font-mono text-foreground">Authorization: Bearer &lt;key&gt;</code> to{' '}
          <code className="font-mono text-foreground">/api/v1</code> or the MCP server.
        </p>
      </details>
      <List empty="You haven’t created any API keys.">
        {keys.map((k) => (
          <Item
            key={k.id}
            metaClassName="sm:grid sm:[&>*+*]:border-l-0 sm:[&>*+*]:pl-0"
            title={
              <span className="flex min-w-0 flex-wrap items-baseline gap-x-2">
                <span className="break-words font-medium">
                  {k.name}
                  {k.organizationId &&
                    ' · ' + (workspaces.find((o) => o.id === k.organizationId)?.name ?? 'Organization')}
                </span>
                <code className="font-mono text-xs text-muted-foreground">{k.keyPrefix}…</code>
              </span>
            }
            meta={
              <>
                <span className="text-foreground/85">Can {scopeNames(k.scopes)}</span>
                <span className="flex flex-wrap gap-x-3 [&>*+*]:border-l [&>*+*]:pl-3">
                  <Expiry at={k.expiresAt} />
                  <span>
                    {k.lastUsedAt ? (
                      <>
                        Last used <RelativeTime value={k.lastUsedAt} />
                      </>
                    ) : (
                      'Never used'
                    )}
                  </span>
                </span>
              </>
            }
          >
            <RemoveButton text="Delete" label={`Delete ${k.name}`} onClick={() => remove(k.id, k.name)} />
          </Item>
        ))}
      </List>

      <Dialog
        open={open}
        onOpenChange={(o) => {
          setOpen(o)
          if (!o) setNewKey(null)
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{newKey ? 'Copy your new key' : 'New API key'}</DialogTitle>
            <DialogDescription>
              {newKey
                ? 'This is the only time it’s shown. Store it somewhere safe, like a password manager or your CI secrets.'
                : 'Name it after what will use it, so you know what breaks if you delete it.'}
            </DialogDescription>
          </DialogHeader>
          {newKey ? (
            <div className="grid gap-3">
              <code className="break-all rounded-lg bg-muted p-3 font-mono text-sm">{newKey}</code>
              <CopyButton value={newKey} label="Copy key" />
            </div>
          ) : (
            <form onSubmit={create} className="grid gap-5">
              <div className="grid gap-2">
                {!!workspaces.length && (
                  <label>
                    Workspace
                    <NativeSelect className="w-full" value={organizationId} onChange={(e) => setOrg(e.target.value)}>
                      <option value="">Personal</option>
                      {workspaces.map((o) => (
                        <option key={o.id} value={o.id}>
                          {o.name}
                        </option>
                      ))}
                    </NativeSelect>
                  </label>
                )}
                <Label htmlFor="key-name">Name</Label>
                <Input
                  id="key-name"
                  placeholder="e.g. Newsletter build script"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </div>
              <div className="grid gap-2">
                <span className="text-sm font-medium">Expires after</span>
                <Segmented
                  label="Expires after"
                  value={expiresInDays}
                  options={EXPIRY_OPTIONS}
                  onChange={setExpiresInDays}
                  className="w-full"
                />
              </div>
              <fieldset className="grid gap-2">
                <legend className="mb-2 text-sm font-medium">What it can do</legend>
                <div className="grid divide-y rounded-lg border">
                  {API_SCOPES.map((scope) => (
                    <label key={scope} className="flex cursor-pointer items-center gap-3 px-3 py-2.5 text-sm">
                      <Checkbox
                        checked={scopes.has(scope)}
                        onCheckedChange={(checked) => {
                          const next = new Set(scopes)
                          if (checked === true) next.add(scope)
                          else next.delete(scope)
                          setScopes(next)
                        }}
                      />
                      <span className="grid gap-0.5">
                        {API_SCOPE_DESCRIPTIONS[scope]}
                        {scope.endsWith(':write') && (
                          <span className="text-sm text-amber-800 dark:text-amber-200">
                            Allows permanent deletion of your links.
                          </span>
                        )}
                      </span>
                    </label>
                  ))}
                </div>
              </fieldset>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={loading || scopes.size === 0}>
                  {loading ? 'Creating…' : 'Create key'}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </Row>
  )
}

/** Expiry date, flagged in amber once it's a week or less away. */
function Expiry({ at }: { at: Date | string }) {
  const days = Math.ceil((new Date(at).getTime() - Date.now()) / 86_400_000)
  if (days > 7)
    return (
      <span>
        Expires <LocalTime value={at} dateOnly />
      </span>
    )
  const text =
    days < 0 ? 'Expired' : days === 0 ? 'Expires today' : days === 1 ? 'Expires tomorrow' : `Expires in ${days} days`
  return <span className="font-medium text-amber-700 dark:text-amber-200">{text}</span>
}

// ---------- Activity ----------

const EVENT_LABELS: Record<string, string> = {
  'auth.sign_in': 'Sign-in',
  'auth.sign_up': 'Account created',
  'auth.password.changed': 'Password changed',
  'auth.password_change': 'Password changed',
  'auth.passkey_add': 'Passkey added',
  'auth.passkey_delete': 'Passkey removed',
  'auth.session.revoked': 'Signed out a session',
  'auth.sessions.revoked_other': 'Signed out other sessions',
  'auth.two_factor_enable': 'Started two-factor setup',
  'auth.two_factor_verify': 'Two-factor code used',
  'auth.two_factor_disable': 'Two-factor turned off',
  'api_key.created': 'API key created',
  'api_key.deleted': 'API key deleted',
  'oauth.app_authorized': 'App connected',
  'oauth.app_disconnected': 'App disconnected',
  'admin.user.created': 'Account created by an admin',
  'admin.user.deactivated': 'Account deactivated',
  'admin.user.reactivated': 'Account reactivated',
  'admin.user.deleted': 'Account deleted',
  'admin.user.role_changed': 'Role changed',
  'admin.user.links_taken_over': 'Links handed over',
}

function eventLabel(action: string) {
  const failed = action.endsWith('.failed')
  const base = action.replace(/\.(failed|succeeded)$/, '')
  const label =
    EVENT_LABELS[base] ??
    base
      .split('.')
      .pop()!
      .replace(/_/g, ' ')
      .replace(/^./, (c) => c.toUpperCase())
  return failed ? `${label} (failed)` : label
}

function ActivityRow() {
  const { securityEvents } = Route.useLoaderData()
  return (
    <Row
      title="Security events"
      hideTitle
      description="The last 20 sign-ins and changes to your account. If you don’t recognize one, change your password."
    >
      <List empty="Nothing recorded yet.">
        {securityEvents.map((event) => (
          <li
            key={event.id}
            className="grid gap-0.5 py-2.5 text-sm sm:flex sm:items-baseline sm:justify-between sm:gap-4"
          >
            <span
              className={cn(
                'flex items-center gap-1.5',
                event.action.endsWith('.failed') && 'font-medium text-red-700 dark:text-red-300',
              )}
            >
              {event.action.endsWith('.failed') && <AlertTriangle aria-hidden className="size-3.5 shrink-0" />}
              {eventLabel(event.action)}
            </span>
            <span className="flex gap-3 text-sm text-foreground/70">
              {event.ip ? <span className="font-mono">{event.ip}</span> : <span className="max-sm:hidden">—</span>}
              <LocalTime value={event.createdAt} />
            </span>
          </li>
        ))}
      </List>
    </Row>
  )
}
