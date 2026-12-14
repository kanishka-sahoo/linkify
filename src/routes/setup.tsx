import { createFileRoute, redirect, useRouter } from '@tanstack/react-router'
import { useState } from 'react'
import { toast } from 'sonner'
import { getBootstrap } from '~/lib/session'
import { authClient } from '~/lib/auth-client'
import { Button } from '~/components/ui/button'
import { Input } from '~/components/ui/input'
import { Badge } from '~/components/ui/badge'
import { PasswordInput } from '~/components/password-input'
import { Field, FieldDescription, FieldLabel, FieldGroup } from '~/components/ui/field'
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
        description="Create the administrator account for this instance. You only do this once."
        footer="After this, you can add members and guests from Administration."
      >
        <div className="mb-6 flex flex-wrap items-center gap-x-2 gap-y-1.5 rounded-lg border bg-muted/40 px-3 py-2.5 text-xs text-muted-foreground">
          <Badge variant="secondary" className="font-mono text-[11px]">
            {host ?? 'your-domain'}/
          </Badge>
          <span>
            Check <code className="font-mono text-foreground">APP_BASE_URL</code> before sharing.
          </span>
        </div>
        <form onSubmit={onSubmit}>
          <FieldGroup>
            <Field className="rounded-xl border bg-muted/30 p-3.5">
              <FieldLabel htmlFor="setup-secret">Setup secret</FieldLabel>
              <PasswordInput
                id="setup-secret"
                value={setupSecret}
                onChange={(e) => setSetupSecret(e.target.value)}
                autoComplete="off"
                className="h-10 bg-background"
                autoFocus
                required
              />
              <FieldDescription>
                Enter <code className="font-mono text-foreground">SETUP_SECRET</code> from your deployment settings.
              </FieldDescription>
            </Field>
            <p className="pt-1 text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Administrator account
            </p>
            <Field>
              <FieldLabel htmlFor="name">Name</FieldLabel>
              <Input
                id="name"
                className="h-10"
                placeholder="Alex Rivera"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="email">Email</FieldLabel>
              <Input
                id="email"
                type="email"
                autoComplete="email"
                placeholder="alex@company.com"
                className="h-10"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="password">Password</FieldLabel>
              <PasswordInput
                id="password"
                autoComplete="new-password"
                minLength={12}
                maxLength={128}
                className="h-10"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
              <FieldDescription>At least 12 characters.</FieldDescription>
            </Field>
            <Button type="submit" className="h-10 w-full" disabled={loading}>
              {loading && <Spinner data-icon="inline-start" />}
              {loading ? 'Creating account…' : 'Create administrator'}
            </Button>
          </FieldGroup>
        </form>
      </AuthCard>
    </AuthShell>
  )
}
