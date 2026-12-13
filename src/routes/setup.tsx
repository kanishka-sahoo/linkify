import { createFileRoute, redirect, useRouter } from '@tanstack/react-router'
import { useState } from 'react'
import { toast } from 'sonner'
import { getBootstrap } from '~/lib/session'
import { authClient } from '~/lib/auth-client'
import { Button } from '~/components/ui/button'
import { Input } from '~/components/ui/input'
import { PasswordInput } from '~/components/password-input'
import { Field, FieldLabel, FieldGroup } from '~/components/ui/field'
import { Spinner } from '~/components/ui/spinner'
import { AuthCard, AuthShell, HostPanel, hostOf } from '~/components/auth-shell'

export const Route = createFileRoute('/setup')({
  beforeLoad: async () => {
    const { needsSetup, shortBase } = await getBootstrap()
    if (!needsSetup) throw redirect({ to: '/login' })
    return { host: hostOf(shortBase) }
  },
  component: SetupPage,
})

function SetupPage() {
  const router = useRouter()
  const { host } = Route.useRouteContext()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [setupSecret, setSetupSecret] = useState('')
  const [loading, setLoading] = useState(false)

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    const { error } = await authClient.signUp.email({
      name,
      email,
      password,
      fetchOptions: {
        headers: { 'x-linkify-setup-secret': setupSecret },
      },
    })
    setLoading(false)
    if (error) {
      toast.error(error.message ?? 'Sign up failed')
      return
    }
    toast.success('Account created')
    router.navigate({ to: '/dashboard' })
  }

  return (
    <AuthShell aside={<HostPanel host={host} />}>
      <AuthCard
        title="Set up Linkify"
        description="Create the administrator account. You only do this once."
        footer="After this, you can add members and guests from the Users page."
      >
        <p className="-mt-4 mb-6 text-pretty text-sm text-muted-foreground">
          Links will start with <span className="font-medium text-foreground">{host ?? 'your domain'}/</span>. Check{' '}
          <code className="font-mono">APP_BASE_URL</code> before sharing your first link.
        </p>
        <form onSubmit={onSubmit}>
          <FieldGroup>
            <Field className="gap-2 rounded-xl border-2 border-primary/25 bg-accent/50 p-4">
              <FieldLabel htmlFor="setup-secret">Setup secret</FieldLabel>
              <PasswordInput
                id="setup-secret"
                value={setupSecret}
                onChange={(e) => setSetupSecret(e.target.value)}
                autoComplete="off"
                className="h-11 bg-background"
                autoFocus
                required
              />
              <p className="text-xs text-muted-foreground">
                Enter <code className="font-mono">SETUP_SECRET</code> from your deployment settings.
              </p>
            </Field>
            <h2 className="mt-2 text-sm font-semibold">Administrator account</h2>
            <Field className="gap-2">
              <FieldLabel htmlFor="name">Name</FieldLabel>
              <Input id="name" className="h-11" value={name} onChange={(e) => setName(e.target.value)} required />
            </Field>
            <Field className="gap-2">
              <FieldLabel htmlFor="email">Email</FieldLabel>
              <Input
                id="email"
                type="email"
                autoComplete="email"
                className="h-11"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </Field>
            <Field className="gap-2">
              <FieldLabel htmlFor="password">Password</FieldLabel>
              <PasswordInput
                id="password"
                autoComplete="new-password"
                minLength={12}
                maxLength={128}
                className="h-11"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
              <p className="text-xs text-muted-foreground">At least 12 characters.</p>
            </Field>
            <Button type="submit" className="h-11" disabled={loading}>
              {loading && <Spinner data-icon="inline-start" />}
              {loading ? 'Creating…' : 'Create account'}
            </Button>
          </FieldGroup>
        </form>
      </AuthCard>
    </AuthShell>
  )
}
