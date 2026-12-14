import { NativeSelect } from '~/components/ui/native-select'
import { createFileRoute, redirect } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { AlertTriangle, ArrowUpRight } from 'lucide-react'
import { approveAuthorization, getAuthorizationRequest, type AuthorizationView } from '~/lib/connected-apps'
import { API_SCOPE_DESCRIPTIONS, type ApiScope } from '~/lib/api-scopes'
import { AuthCard, AuthShell } from '~/components/auth-shell'
import { Alert, AlertDescription, AlertTitle } from '~/components/ui/alert'
import { Field, FieldGroup, FieldLabel, FieldLegend, FieldSet } from '~/components/ui/field'
import { Button } from '~/components/ui/button'
import { Checkbox } from '~/components/ui/checkbox'

export const Route = createFileRoute('/oauth/authorize')({
  validateSearch: (search: Record<string, unknown>) =>
    Object.fromEntries(Object.entries(search).filter((e): e is [string, string] => typeof e[1] === 'string')),
  loaderDeps: ({ search }) => ({ search }),
  loader: async ({ deps, location }) => {
    const view = await getAuthorizationRequest({ data: deps.search })
    if (view.kind === 'signed-out') throw redirect({ to: '/login', search: { redirect: location.href } })
    return view
  },
  staleTime: 0,
  gcTime: 0,
  component: AuthorizePage,
})

function leave(url: string) {
  window.location.assign(url)
}

function AuthorizePage() {
  const view = Route.useLoaderData()
  return (
    <AuthShell>
      {view.kind === 'consent' ? (
        <Consent view={view} />
      ) : view.kind === 'redirect' ? (
        <Redirecting url={view.url} />
      ) : (
        <AuthCard boxed title="Can't connect this app" description={view.message}>
          <Alert>
            <AlertTriangle />
            <AlertTitle>How to fix it</AlertTitle>
            <AlertDescription>
              In the app, remove the Linkify connector, add it again with the same address, then sign in when asked.
            </AlertDescription>
          </Alert>
          <p className="mt-6 text-sm text-muted-foreground">
            You can close this tab, or{' '}
            <a href="/dashboard" className="font-medium text-foreground underline underline-offset-4">
              go to your links
            </a>
            .
          </p>
        </AuthCard>
      )}
    </AuthShell>
  )
}

function Redirecting({ url }: { url: string }) {
  useEffect(() => leave(url), [url])
  return (
    <AuthCard boxed title="Returning to the app…" description="The app's request couldn't be completed.">
      <Button variant="outline" className="w-full" onClick={() => leave(url)}>
        Continue
      </Button>
    </AuthCard>
  )
}

function Consent({ view }: { view: Extract<AuthorizationView, { kind: 'consent' }> }) {
  const [organizationId, setOrg] = useState('')
  const [scopes, setScopes] = useState<Set<ApiScope>>(new Set(view.scopes.filter((s) => !s.endsWith(':write'))))
  const [busy, setBusy] = useState(false)

  async function approve(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    try {
      const { url } = await approveAuthorization({ data: { ...view.params, organizationId, scopes: [...scopes] } })
      leave(url)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not approve the app')
      setBusy(false)
    }
  }

  function deny() {
    setBusy(true)
    leave(view.denyUrl)
  }

  return (
    <AuthCard
      boxed
      title={
        <>
          Connect <span className="break-words">{view.clientName}</span>
        </>
      }
      description={
        <>
          {view.clientName} is requesting access to your Linkify account{' '}
          <span className="font-medium text-foreground">{view.account}</span>.
        </>
      }
      footer="You can disconnect it any time from Settings → Connected apps."
    >
      <form onSubmit={approve}>
        <FieldGroup>
          {!!view.workspaces.length && (
            <Field>
              <FieldLabel htmlFor="oauth-org">Workspace</FieldLabel>
              <NativeSelect id="oauth-org" className="w-full" value={organizationId} onChange={(e) => setOrg(e.target.value)}>
                <option value="">Personal</option>
                {view.workspaces.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}
                  </option>
                ))}
              </NativeSelect>
            </Field>
          )}
          <FieldSet>
            <FieldLegend variant="label">Permissions</FieldLegend>
            <div className="flex flex-col divide-y rounded-lg border">
              {view.scopes.map((scope) => (
                <label key={scope} className="flex cursor-pointer items-start gap-3 px-3.5 py-3 text-sm transition-colors hover:bg-muted/40">
                  <Checkbox
                    className="mt-0.5"
                    checked={scopes.has(scope)}
                    onCheckedChange={(checked) => {
                      const next = new Set(scopes)
                      if (checked === true) next.add(scope)
                      else next.delete(scope)
                      setScopes(next)
                    }}
                  />
                  <span className="flex flex-col gap-0.5">
                    <span className="font-medium">{API_SCOPE_DESCRIPTIONS[scope]}</span>
                    {scope.endsWith(':write') && (
                      <span className="text-xs text-amber-700 dark:text-amber-300">
                        Allows permanent deletion of your links.
                      </span>
                    )}
                  </span>
                </label>
              ))}
            </div>
          </FieldSet>
          <div className="flex items-start gap-2.5 rounded-lg border bg-muted/40 p-3 text-xs text-muted-foreground">
            <ArrowUpRight className="mt-0.5 size-4 shrink-0" />
            <span>
              After approving, you will return to{' '}
              <span className="font-mono font-medium text-foreground">{view.redirectHost}</span>. Only allow apps you trust.
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <Button type="button" variant="outline" className="h-10" onClick={deny} disabled={busy}>
              Deny
            </Button>
            <Button type="submit" className="h-10" disabled={busy || scopes.size === 0}>
              Allow access
            </Button>
          </div>
        </FieldGroup>
      </form>
    </AuthCard>
  )
}
