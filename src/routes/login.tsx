import { Alert, AlertDescription } from '~/components/ui/alert'
import { Separator } from '~/components/ui/separator'
import { Link, createFileRoute, redirect, useRouter } from '@tanstack/react-router'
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
  validateSearch: (search: Record<string, unknown>): { redirect?: string; add?: boolean } => {
    const target = safeRedirect(search.redirect)
    const add = search.add === 1 || search.add === '1' || search.add === true || search.add === 'true'
    return { ...(target ? { redirect: target } : {}), ...(add ? { add: true } : {}) }
  },
  beforeLoad: async ({ search }) => {
    const { needsSetup, user, shortBase, saml, oidc } = await getBootstrap()
    if (needsSetup) throw redirect({ to: '/setup' })
    if (user && !search.add) throw redirect({ href: search.redirect ?? '/dashboard' })
    return { saml, oidc, host: hostOf(shortBase), signedInAs: user?.email ?? null }
  },
  component: LoginPage,
})

function LoginPage() {
  const router = useRouter()
  const { redirect: target, add } = Route.useSearch()
  const { host, saml, oidc, signedInAs } = Route.useRouteContext()
  const [error, setError] = useState('')
  const adding = Boolean(add && signedInAs)
  // Hard navigation when switching/adding accounts clears all in-memory router & React caches.
  const done = () => {
    const dest = target ?? '/dashboard'
    if (adding) window.location.assign(dest)
    else router.navigate({ href: dest })
  }
  const [login, setLogin] = useState('')
  const [password, setPassword] = useState('')
  const [totpCode, setTotpCode] = useState('')
  const [awaitingTotp, setAwaitingTotp] = useState(false)
  const [loading, setLoading] = useState(false)

  async function onPasswordSubmit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError('')
    const onSuccess = ({ data }: { data: unknown }) => {
      if ((data as { twoFactorRedirect?: boolean })?.twoFactorRedirect) {
        setAwaitingTotp(true)
      } else {
        done()
      }
    }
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
        title={awaitingTotp ? 'Two-factor verification' : adding ? 'Add another account' : 'Sign in to Linkify'}
        description={
          awaitingTotp ? (
            'Enter the 6-digit code from your authenticator app.'
          ) : adding ? (
            <>Sign in to another account on this device without signing out of {signedInAs}.</>
          ) : (
            <>Manage your short links on {host ?? 'this domain'}.</>
          )
        }
        footer={
          !awaitingTotp &&
          (adding ? (
            <Link to="/dashboard" className="inline-flex items-center gap-1.5 font-medium text-foreground hover:underline">
              <ArrowLeft className="size-3.5" /> Back to dashboard
            </Link>
          ) : (
            'No account? Ask an administrator to invite you.'
          ))
        }
      >
        {error && (
          <Alert variant="destructive" className="mb-5">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
        {awaitingTotp ? (
          <form onSubmit={onTotpSubmit}>
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor="totp">Authenticator code</FieldLabel>
                <Input
                  id="totp"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  placeholder="000000"
                  className="h-12 text-center font-mono text-xl tracking-[0.45em]"
                  value={totpCode}
                  onChange={(e) => setTotpCode(e.target.value)}
                  autoFocus
                  required
                />
              </Field>
              <Button type="submit" className="h-10 w-full" disabled={loading}>
                {loading && <Spinner data-icon="inline-start" />}
                {loading ? 'Verifying…' : 'Verify code'}
              </Button>
              <Button
                type="button"
                variant="ghost"
                className="w-full text-muted-foreground"
                onClick={() => {
                  setAwaitingTotp(false)
                  setError('')
                }}
              >
                <ArrowLeft data-icon="inline-start" /> Use a different account
              </Button>
            </FieldGroup>
          </form>
        ) : (
          <div className="flex flex-col gap-5">
            <form onSubmit={onPasswordSubmit}>
              <FieldGroup>
                <Field>
                  <FieldLabel htmlFor="login">Email or username</FieldLabel>
                  <Input
                    id="login"
                    autoComplete="username"
                    autoCapitalize="none"
                    spellCheck={false}
                    placeholder="you@company.com"
                    className="h-10"
                    value={login}
                    onChange={(e) => setLogin(e.target.value)}
                    autoFocus
                    required
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="password">Password</FieldLabel>
                  <PasswordInput
                    id="password"
                    autoComplete="current-password"
                    className="h-10"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                  />
                </Field>
                <Button type="submit" className="h-10 w-full" disabled={loading}>
                  {loading && <Spinner data-icon="inline-start" />}
                  {loading ? 'Signing in…' : 'Continue'}
                </Button>
              </FieldGroup>
            </form>
            <div className="flex items-center gap-3 text-xs text-muted-foreground">
              <Separator className="flex-1" />
              <span>or</span>
              <Separator className="flex-1" />
            </div>
            <div className="flex flex-col gap-2">
              {saml && (
                <Button asChild variant="outline" className="h-10 w-full">
                  <a href="/api/saml">Sign in with SAML</a>
                </Button>
              )}
              {oidc && (
                <Button
                  type="button"
                  variant="outline"
                  className="h-10 w-full"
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
              <Button type="button" variant="outline" className="h-10 w-full" onClick={onPasskey} disabled={loading}>
                <KeyRound data-icon="inline-start" /> Sign in with a passkey
              </Button>
            </div>
          </div>
        )}
      </AuthCard>
    </AuthShell>
  )
}
