import { Alert, AlertDescription } from '~/components/ui/alert'
import { Separator } from '~/components/ui/separator'
import { createFileRoute, redirect, useRouter } from '@tanstack/react-router'
import { useState } from 'react'
import { ArrowLeft, KeyRound } from 'lucide-react'
import { getBootstrap } from '~/lib/session'
import { authClient } from '~/lib/auth-client'
import { Button } from '~/components/ui/button'
import { Input } from '~/components/ui/input'
import { PasswordInput } from '~/components/password-input'
import { Field, FieldLabel, FieldGroup } from '~/components/ui/field'
import { Spinner } from '~/components/ui/spinner'
import { AuthCard, AuthShell, SignInPanel, hostOf } from '~/components/auth-shell'

/**
 * Where to go after signing in: a same-origin path (e.g. back to an app's
 * OAuth consent screen), never another site.
 */
function safeRedirect(value: unknown) {
  return typeof value === 'string' && value.startsWith('/') && !value.startsWith('//') && !value.startsWith('/\\')
    ? value
    : undefined
}

export const Route = createFileRoute('/login')({
  validateSearch: (search: Record<string, unknown>): { redirect?: string } => {
    const target = safeRedirect(search.redirect)
    return target ? { redirect: target } : {}
  },
  beforeLoad: async ({ search }) => {
    const { needsSetup, user, shortBase, saml, oidc } = await getBootstrap()
    if (needsSetup) throw redirect({ to: '/setup' })
    if (user) throw redirect({ href: search.redirect ?? '/dashboard' })
    return { saml, oidc, host: hostOf(shortBase) }
  },
  component: LoginPage,
})

function LoginPage() {
  const router = useRouter()
  const { redirect: target } = Route.useSearch()
  const { host, saml, oidc } = Route.useRouteContext()
  const [error, setError] = useState('')
  const done = () => router.navigate({ href: target ?? '/dashboard' })
  const [login, setLogin] = useState('')
  const [password, setPassword] = useState('')
  const [totpCode, setTotpCode] = useState('')
  const [awaitingTotp, setAwaitingTotp] = useState(false)
  const [loading, setLoading] = useState(false)

  async function onPasswordSubmit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError('')
    // better-auth signals a pending 2FA challenge via twoFactorRedirect
    const onSuccess = ({ data }: { data: unknown }) => {
      if ((data as { twoFactorRedirect?: boolean })?.twoFactorRedirect) {
        setAwaitingTotp(true)
      } else {
        done()
      }
    }
    // Usernames can't contain '@', so anything with one is an email.
    const { error } = login.includes('@')
      ? await authClient.signIn.email({ email: login.trim(), password }, { onSuccess })
      : await authClient.signIn.username({ username: login.trim(), password }, { onSuccess })
    setLoading(false)
    if (error)
      setError(
        error.status === 401
          ? 'Incorrect email, username, or password.'
          : (error.message ?? 'Sign-in failed. Try again.'),
      )
  }

  async function onTotpSubmit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError('')
    const { error } = await authClient.twoFactor.verifyTotp({ code: totpCode })
    setLoading(false)
    if (error) {
      setError('That code didn’t match. Codes change every 30 seconds, so use the current one.')
      return
    }
    done()
  }

  async function onPasskey() {
    setLoading(true)
    setError('')
    const { error } = await authClient.signIn.passkey()
    setLoading(false)
    if (error) {
      if (error.status !== 400) setError(error.message ?? 'Passkey sign-in failed. Try again or use your password.')
      return
    }
    done()
  }

  return (
    <AuthShell aside={<SignInPanel host={host} />}>
      <AuthCard
        title={awaitingTotp ? 'Enter your code' : 'Sign in'}
        description={
          awaitingTotp ? (
            'Open your authenticator app and enter the 6-digit code for Linkify.'
          ) : (
            <>Manage your short links on {host ?? 'this domain'}.</>
          )
        }
        footer={!awaitingTotp && 'No account? Ask an administrator to add you.'}
      >
        {error && (
          <Alert variant="destructive" className="mb-5">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
        {awaitingTotp ? (
          <form onSubmit={onTotpSubmit}>
            <FieldGroup>
              <Field className="gap-2">
                <FieldLabel htmlFor="totp">Authenticator code</FieldLabel>
                <Input
                  id="totp"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  placeholder="123456"
                  className="h-12 text-center font-mono text-xl tracking-[0.5em]"
                  value={totpCode}
                  onChange={(e) => setTotpCode(e.target.value)}
                  autoFocus
                  required
                />
              </Field>
              <Button type="submit" className="h-11" disabled={loading}>
                {loading && <Spinner data-icon="inline-start" />}
                {loading ? 'Verifying…' : 'Verify'}
              </Button>
              <Button
                type="button"
                variant="ghost"
                className="text-muted-foreground"
                onClick={() => {
                  setAwaitingTotp(false)
                  setError('')
                }}
              >
                <ArrowLeft /> Use a different account
              </Button>
            </FieldGroup>
          </form>
        ) : (
          <div className="grid gap-5">
            <form onSubmit={onPasswordSubmit}>
              <FieldGroup>
                <Field className="gap-2">
                  <FieldLabel htmlFor="login">Email or username</FieldLabel>
                  <Input
                    id="login"
                    autoComplete="username"
                    autoCapitalize="none"
                    spellCheck={false}
                    className="h-11"
                    value={login}
                    onChange={(e) => setLogin(e.target.value)}
                    autoFocus
                    required
                  />
                </Field>
                <Field className="gap-2">
                  <FieldLabel htmlFor="password">Password</FieldLabel>
                  <PasswordInput
                    id="password"
                    autoComplete="current-password"
                    className="h-11"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                  />
                </Field>
                <Button type="submit" className="h-11" disabled={loading}>
                  {loading && <Spinner data-icon="inline-start" />}
                  {loading ? 'Signing in…' : 'Sign in'}
                </Button>
              </FieldGroup>
            </form>
            <div className="flex items-center gap-3 text-xs text-muted-foreground">
              <Separator className="flex-1" />
              or
              <Separator className="flex-1" />
            </div>
            {saml && (
              <Button asChild variant="outline">
                <a href="/api/saml">Sign in with SAML</a>
              </Button>
            )}
            {oidc && (
              <Button
                type="button"
                variant="outline"
                onClick={async () => {
                  try {
                    const result = await authClient.signIn.social({
                      provider: 'work',
                      callbackURL: target ?? '/dashboard',
                    })
                    if (result.error) setError('Organization sign-in unavailable')
                  } catch {
                    setError('Organization sign-in unavailable')
                  }
                }}
              >
                Sign in with your organization
              </Button>
            )}
            <Button type="button" variant="outline" className="h-11" onClick={onPasskey} disabled={loading}>
              <KeyRound /> Sign in with a passkey
            </Button>
          </div>
        )}
      </AuthCard>
    </AuthShell>
  )
}
