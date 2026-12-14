import { PageHeader } from '~/components/page-header'
import { DashboardSkeleton } from '~/components/route-status'
import { Badge } from '~/components/ui/badge'
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '~/components/ui/breadcrumb'
import { Alert, AlertDescription } from '~/components/ui/alert'
import { Empty, EmptyTitle } from '~/components/ui/empty'
import { InputGroup, InputGroupInput, InputGroupAddon } from '~/components/ui/input-group'
import { useDecision } from '~/components/confirm-dialog'
import { Checkbox } from '~/components/ui/checkbox'
import { Textarea } from '~/components/ui/textarea'
import { NativeSelect } from '~/components/ui/native-select'
import { createFileRoute, redirect } from '@tanstack/react-router'
import { useEffect, useState, type FormEvent } from 'react'
import {
  Search,
  ChevronRight,
  SlidersHorizontal,
  GitBranch,
  History,
  ArrowDown,
  ArrowUp,
  ArrowLeft,
  ChartNoAxesCombined,
  ContactRound,
  Globe,
  HeartPulse,
  LockKeyhole,
  Palette,
  Plug,
  QrCode,
  Signpost,
  Workflow,
} from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '~/components/ui/button'
import { Input } from '~/components/ui/input'
import { Shares } from '~/components/shares'
import { catalog, metrics, parameter, recipes, manifest } from '~/lib/toolkit'
const groups = [
  ['Publish & share', ['bio', 'qr', 'share', 'alias']],
  ['Manage links', ['library', 'health', 'operations', 'workflow']],
  ['Measure', ['campaign', 'site']],
  ['Customize', ['plugins', 'apps', 'features']],
] as const
const tools = [
  ['library', 'History & monitoring', 'Choose a link to review revisions or set up alerts.', History],
  ['operations', 'Operations', 'Manage routing rules, drafts and approvals.', GitBranch],
  ['features', 'Features', 'Choose which tools and shortcuts to show.', SlidersHorizontal],
  ['bio', 'Link in bio', 'Publish a page of links, media and forms.', ContactRound],
  ['qr', 'QR Studio', 'Design codes and track printed placements.', QrCode],
  ['share', 'Secure shares', 'Send expiring notes, files and one-time secrets.', LockKeyhole],
  ['alias', 'Go shortcuts', 'Find a shortcut for your team.', Signpost],
  ['campaign', 'Campaigns', 'Schedule links and compare conversions.', ChartNoAxesCombined],
  ['health', 'Link health', 'Review dependencies, duplicates and outages.', HeartPulse],
  ['workflow', 'Workflows', 'Automate notifications and change proposals.', Workflow],
  ['site', 'Website analytics', 'Count consented visits and custom events.', Globe],
  ['plugins', 'Themes & templates', 'Install colors and QR designs.', Palette],
  ['apps', 'Connected apps', 'Save links from your browser and mobile apps.', Plug],
] as const
const box = 'flex min-w-0 flex-col gap-4 rounded-xl border bg-card p-5 shadow-2xs'
const line = 'flex flex-wrap items-center gap-2'
const field = 'w-full min-w-0 max-w-full rounded-lg border bg-background p-2.5 text-sm'
const muted = 'text-xs text-muted-foreground'
type Row = Record<string, any>
type Data = {
  connector: string | null
  community: Row[]
  uid: string
  sharing: boolean
  email: boolean
  links: Row[]
  assets: Row[]
  teams: Row[]
  aliases: Row[]
  admin: boolean
  analytics: boolean
  plugins: boolean
}
async function call(org: string, action: string, d: Row = {}) {
  const r = await fetch('/api/tools', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ ...d, org, action }),
  })
  const v = await r.json()
  if (!r.ok) throw Error(v.error || 'Unavailable')
  return v
}
function download(v: unknown) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([JSON.stringify(v, null, 2)], { type: 'application/json' }))
  a.download = 'linkify.json'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 10000)
}
export const Route = createFileRoute('/dashboard/tools')({
  beforeLoad: ({ context }) => {
    if (context.user.role === 'guest') throw redirect({ to: '/dashboard' })
  },
  validateSearch: (v: Record<string, unknown>) => ({ org: String(v.org || ''), tool: String(v.tool || '') }),
  component: Tools,
})
function Tools() {
  const { decide } = useDecision()
  const { org, tool } = Route.useSearch()
  const [data, set] = useState<Data>(),
    [error, warn] = useState('')
  const [query, filter] = useState(''),
    [sample, input] = useState(''),
    [type, choose] = useState('none'),
    [link, pick] = useState('')
  const [term, setTerm] = useState('')
  const [signature, sign] = useState('')
  const [def, change] = useState(JSON.stringify(catalog[0], null, 2))
  const [busy, working] = useState(false)
  const load = () =>
    call(org, 'list')
      .then(set)
      .catch((e) => warn(e.message))
  useEffect(() => {
    void load()
  }, [org])
  const path = (tool = '') => '/dashboard/tools?' + new URLSearchParams({ org, tool })
  if (!data)
    return error ? (
      <Alert variant="destructive" className="flex flex-wrap items-center justify-between gap-4">
        <AlertDescription>{error}</AlertDescription>
        <Button
          variant="outline"
          size="sm"
          className="text-foreground"
          onClick={() => {
            warn('')
            void load()
          }}
        >
          Try again
        </Button>
      </Alert>
    ) : (
      <DashboardSkeleton />
    )
  const available = tools.filter(([key]) =>
    key === 'share'
      ? !org && data.sharing
      : key === 'alias'
        ? !!org
        : ['bio', 'site', 'plugins'].includes(key)
          ? data.admin && (key !== 'plugins' || data.plugins)
          : true,
  )
  const workspace = '/dashboard/workspaces?org=' + encodeURIComponent(org)
  const destinations: Record<string, string> = {
    library: workspace,
    operations: workspace + '&view=Operations',
    features: workspace + '&view=Features',
    bio: '/dashboard/bio?org=' + encodeURIComponent(org),
    qr: workspace + '&studio=',
  }
  const selected = available.find(([key]) => key === tool && !Object.hasOwn(destinations, key))
  const results = available.filter(([, title, description]) =>
    (title + ' ' + description).toLowerCase().includes(term.trim().toLowerCase()),
  )
  if (!selected)
    return (
      <section className="flex flex-col gap-6">
        <PageHeader
          title="Tools"
          description="Extend your links with bio pages, QR Studio, campaigns, workflows, and more."
          actions={
            <InputGroup className="bg-card sm:w-72">
              <InputGroupAddon>
                <Search aria-hidden />
              </InputGroupAddon>
              <InputGroupInput
                type="search"
                aria-label="Find a tool"
                placeholder="Search tools…"
                value={term}
                onChange={(e) => setTerm(e.target.value)}
              />
            </InputGroup>
          }
        />
        {!results.length && (
          <Empty className="rounded-xl border bg-card py-14">
            <EmptyTitle>No tools match your search</EmptyTitle>
            <Button variant="outline" size="sm" onClick={() => setTerm('')}>
              Clear search
            </Button>
          </Empty>
        )}
        <div className="flex flex-col gap-8">
          {groups.map(([group, keys]) => {
            const entries = keys.flatMap((key) => results.filter(([id]) => id === key))
            if (!entries.length) return null
            return (
              <section key={group} data-category={group} className="flex min-w-0 flex-col gap-3">
                <h2 className="text-xs font-medium uppercase tracking-wider text-muted-foreground">{group}</h2>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {entries.map(([key, title, desc, Icon]) => {
                    const count = data.assets.filter(
                      (a) => a.kind === key || (key === 'plugins' && ['theme', 'qr'].includes(a.kind)),
                    ).length
                    return (
                      <a
                        key={key}
                        href={destinations[key] ?? path(key)}
                        className="group flex items-start gap-3.5 rounded-xl border bg-card p-4 shadow-2xs transition-all hover:border-foreground/20 hover:bg-accent/30 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
                      >
                        <span className="tool-icon grid size-9 shrink-0 place-items-center rounded-lg">
                          <Icon className="size-4" aria-hidden />
                        </span>
                        <div className="flex min-w-0 flex-1 flex-col gap-1">
                          <div className="flex items-center justify-between gap-2">
                            <h3 className="truncate text-sm font-medium text-foreground">
                              {title}
                              {count > 0 && (
                                <Badge variant="secondary" className="ml-2 px-1.5 text-[11px] font-normal">
                                  {count}
                                </Badge>
                              )}
                            </h3>
                            <ChevronRight
                              className="size-4 shrink-0 text-muted-foreground/60 transition-transform group-hover:text-foreground motion-safe:group-hover:translate-x-0.5"
                              aria-hidden
                            />
                          </div>
                          <p className="text-xs leading-relaxed text-muted-foreground">{desc}</p>
                        </div>
                      </a>
                    )
                  })}
                </div>
              </section>
            )
          })}
        </div>
      </section>
    )
  const run = async (action: string, d: Row = {}) => {
    working(true)
    try {
      const r = await call(org, action, d)
      toast.success(r.message || 'Saved')
      await load()
      return true
    } catch (e) {
      toast.error((e as Error).message)
      return false
    } finally {
      working(false)
    }
  }
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = e.currentTarget,
      d: Row = Object.fromEntries(new FormData(form))
    d.kind = tool
    try {
      if (tool === 'plugins') {
        const pkg = manifest(JSON.parse(def))
        d.kind = pkg.kind
        d.name = pkg.name
        d.definition = def
        d.signature = signature
      }
      for (const k of ['start', 'expires']) if (d[k]) d[k] = new Date(d[k]).toISOString()
      d.timezone = Intl.DateTimeFormat().resolvedOptions().timeZone
      if (await run('create', d)) {
        form.reset()
        pick('')
        choose('none')
      }
    } catch (e) {
      toast.error((e as Error).message)
    }
  }
  const options = data.links
    .filter((l) => tool !== 'campaign' || l.public)
    .map((l) => (
      <option key={l.id} value={l.id}>
        /{l.code} {l.title}
      </option>
    ))
  const target = (
    <label>
      Managed link
      <NativeSelect required className="w-full" name="link" value={link} onChange={(e) => pick(e.target.value)}>
        <option value="">Choose a link</option>
        {options}
      </NativeSelect>
    </label>
  )
  const list = data.assets.filter((a) => (tool === 'plugins' ? ['theme', 'qr'].includes(a.kind) : a.kind === tool))
  const digest = data.assets.find((a) => a.owner === data.uid && a.kind === 'digest' && a.name === tool)
  const items = (
    <div className="grid min-w-0 grid-cols-1 content-start gap-4">
      <h2 className="font-semibold">Saved {selected[1].toLowerCase()}</h2>
      {!list.length && <p className={muted}>Nothing saved yet.</p>}
      {list.map((a) => (
        <article key={a.id} className={box}>
          <div className={line}>
            <strong>{a.name}</strong>
            <span
              className={
                'ml-auto rounded-full px-2 py-1 text-xs ' +
                (a.enabled ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300' : 'bg-muted')
              }
            >
              {a.enabled ? 'Active' : 'Paused'}
            </span>
          </div>
          {a.code && <p>/{a.code}</p>}
          {tool === 'campaign' && (
            <>
              <Copy path={'/c/' + a.id} />
              <div className={line}>
                <a
                  className="text-primary"
                  href={'/dashboard/workspaces?' + new URLSearchParams({ org, studio: '', campaign: a.id })}
                >
                  Create campaign QR
                </a>
                {data.admin && (
                  <a className="text-primary" href={'/dashboard/bio?org=' + encodeURIComponent(org)}>
                    Add to a bio page
                  </a>
                )}
              </div>
              <p>
                {a.config.goal} · {a.config.source} · {a.config.currency} {a.config.budget ?? '—'}
              </p>
              <p className={muted}>
                {a.due ? new Date(a.due).toLocaleString() : 'Immediately'} →{' '}
                {a.expires ? new Date(a.expires).toLocaleString() : 'No end date'} · {a.config.timezone}
              </p>
              {a.config.variant && (
                <p>
                  {a.config.stopped ? (
                    'Variant B stopped'
                  ) : (
                    <>
                      Random per visit · B receives {a.config.weight}% until {a.config.sample} visits{' '}
                      <Button variant="outline" onClick={() => run('stop', { id: a.id })}>
                        Return to A
                      </Button>
                    </>
                  )}
                </p>
              )}
              {data.analytics && a.can_measure ? (
                <>
                  <Stats a={a} org={org} />
                  {a.config.report ? (
                    <>
                      <Copy path={'/report/' + a.config.report} />
                      <Button variant="outline" onClick={() => run('revoke', { id: a.id })}>
                        Revoke report
                      </Button>
                    </>
                  ) : (
                    <Button
                      variant="outline"
                      onClick={async () => {
                        if (
                          await decide(
                            'Publish report',
                            false,
                            'Publish impressions, visits and conversions for seven days?',
                          )
                        )
                          void run('publish', { id: a.id })
                      }}
                    >
                      Publish client report
                    </Button>
                  )}
                </>
              ) : (
                <p>Analytics disabled or statistics access required</p>
              )}
            </>
          )}
          {tool === 'site' &&
            (!a.config.verified ? (
              <>
                <p>Set a DNS TXT record at _linkify.{a.name}</p>
                <code>{a.config.challenge}</code>
                <Button onClick={() => run('verify', { id: a.id })}>Verify domain</Button>
              </>
            ) : (
              <>
                <code>{`<script defer src="${location.origin}/linkify.js" data-site="${a.id}"></script>`}</code>
                <p>
                  Set window.linkifyConsent to true only after consent. Call window.linkifyTrack() after late consent.
                </p>
                <Stats a={a} org={org} />
                {data.connector && a.enabled && (
                  <Button
                    variant="outline"
                    disabled={busy}
                    onClick={async () => {
                      if (
                        await decide(
                          'Send totals',
                          false,
                          'Send this site ID and event totals to ' + data.connector + ' once?',
                        )
                      )
                        void run('exportSite', { id: a.id, host: data.connector })
                    }}
                  >
                    Send totals to {data.connector}
                  </Button>
                )}
              </>
            ))}
          {tool === 'workflow' && (
            <>
              <p>
                {a.config.trigger} · {a.config.threshold} → {a.config.steps.map((s: Row) => s.effect).join(' → ')}
              </p>
              <Button
                variant="outline"
                onClick={() => {
                  const { position, retries, ...definition } = a.config
                  download(definition)
                }}
              >
                Export JSON
              </Button>
              {!a.enabled && (a.config.retries > 0 || a.config.position > 0) && (
                <Button disabled={busy} onClick={() => run('replay', { id: a.id })}>
                  Retry unfinished steps
                </Button>
              )}
              {a.history?.map((e: Row, i: number) => (
                <p key={i} className={muted}>
                  {new Date(e.created).toLocaleString()} · {e.detail.action || e.kind}
                </p>
              ))}
            </>
          )}
          {tool === 'plugins' && (
            <>
              <p>
                {a.kind === 'qr' ? 'QR template' : 'Page theme'} · v{a.config.version}
              </p>
              {a.config.previous && (
                <Button onClick={() => run('rollback', { id: a.id })}>Restore v{a.config.previous.version}</Button>
              )}
            </>
          )}
          <div className={line}>
            {(tool !== 'site' || a.config.verified) && (
              <Button disabled={busy} variant="outline" onClick={() => run('toggle', { id: a.id })}>
                {a.enabled ? 'Pause' : 'Enable'}
              </Button>
            )}
            <Button
              disabled={busy}
              variant="ghost"
              onClick={async () => {
                if (await decide('Delete item', true, 'Delete this item and its recorded events?'))
                  void run('delete', { id: a.id })
              }}
            >
              Delete
            </Button>
          </div>
        </article>
      ))}
    </div>
  )
  let preview = ''
  try {
    preview = parameter(data.links.find((l) => l.id === link)?.url, type, sample)
  } catch {}
  return (
    <section className="flex min-w-0 flex-col gap-6 text-sm [overflow-wrap:anywhere]">
      <Breadcrumb>
        <BreadcrumbList>
          <BreadcrumbItem>
            <BreadcrumbLink href={path()}>Tools</BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbPage>{selected[1]}</BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>
      <PageHeader title={selected[1]} description={selected[2]} />
      {['site', 'health'].includes(tool) && (digest || data.email) && (
        <div className={line}>
          {digest ? (
            <>
              <span>{digest.enabled ? 'Weekly report scheduled' : 'Delivery paused'}</span>
              <Button variant="outline" onClick={() => run('delete', { id: digest.id })}>
                Cancel email report
              </Button>
            </>
          ) : (
            <Button variant="outline" onClick={() => run('create', { kind: 'digest', name: tool })}>
              Email me a weekly summary
            </Button>
          )}
        </div>
      )}
      {tool === 'share' ? (
        <Shares />
      ) : tool === 'health' ? (
        <Health org={org} data={data} run={run} />
      ) : tool === 'apps' ? (
        <section className={box}>
          <h2 className="font-semibold">Save a link</h2>
          <p>
            Install Linkify from your browser menu. On supported phones, select Linkify from Share or paste a URL on the
            dashboard.
          </p>
          <a className="text-primary" href="/dashboard">
            Open dashboard
          </a>
          <p>
            Use a workspace credential for the browser extension and desktop actions. Revoke unused access in settings.
          </p>
          <a className="text-primary" href="/dashboard/settings">
            Manage access
          </a>
        </section>
      ) : (
        <div className="grid min-w-0 grid-cols-1 items-start gap-6 lg:grid-cols-2">
          <div className="grid min-w-0 grid-cols-1 gap-5">
            {tool === 'alias' && (
              <div className={box}>
                <Input placeholder="Search shortcuts" value={query} onChange={(e) => filter(e.target.value)} />
                <Input placeholder="Optional parameter" value={sample} onChange={(e) => input(e.target.value)} />
                {data.aliases
                  .filter((a) => a.name.includes(query.toLowerCase()))
                  .map((a) => (
                    <a
                      className="text-primary"
                      key={a.id}
                      href={
                        '/go/' +
                        a.name +
                        (a.type === 'none' ? '' : '/' + encodeURIComponent(sample)) +
                        '?' +
                        new URLSearchParams({ org, pick: a.id })
                      }
                    >
                      go/{a.name}
                      {a.type === 'none' ? '' : '/' + a.type} · {a.team || 'Workspace'} {a.recent ? '· Recent' : ''}
                    </a>
                  ))}
              </div>
            )}
            {(tool !== 'alias' || data.admin) && (
              <form className={box} onSubmit={submit}>
                <h2 className="text-lg font-semibold">
                  {
                    (
                      {
                        alias: 'New shortcut',
                        site: 'Register a site',
                        workflow: 'Build a workflow',
                        campaign: 'New campaign',
                        plugins: 'Install a package',
                      } as Record<string, string>
                    )[tool]
                  }
                </h2>
                {tool !== 'plugins' && (
                  <label>
                    {tool === 'site' ? 'Domain' : 'Name'}
                    <Input
                      name="name"
                      required
                      maxLength={120}
                      placeholder={tool === 'site' ? 'www.example.org' : tool === 'alias' ? 'payroll' : ''}
                    />
                  </label>
                )}
                {['alias', 'campaign', 'workflow'].includes(tool) && target}
                {tool === 'alias' && (
                  <>
                    <label>
                      Team
                      <NativeSelect className="w-full" name="team">
                        <option value="">Workspace default</option>
                        {data.teams.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.name}
                          </option>
                        ))}
                      </NativeSelect>
                    </label>
                    <label>
                      Append a path segment
                      <NativeSelect
                        className="w-full"
                        name="type"
                        value={type}
                        onChange={(e) => choose(e.target.value)}
                      >
                        <option>none</option>
                        <option>number</option>
                        <option>slug</option>
                      </NativeSelect>
                    </label>
                    {type !== 'none' && (
                      <>
                        <Input value={sample} onChange={(e) => input(e.target.value)} placeholder="Sample parameter" />
                        <p>{preview || 'Choose a link and valid sample'}</p>
                      </>
                    )}
                  </>
                )}
                {tool === 'campaign' && (
                  <>
                    <label>
                      Campaign source
                      <Input name="source" required defaultValue="newsletter" />
                    </label>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={(e) => {
                        try {
                          const p = JSON.parse(localStorage.getItem('linkify-campaign-presets') || '[]').at(-1)?.values
                          if (!p) throw Error()
                          const f = e.currentTarget.form!
                          f.source.value = p.utm_source
                          ;(f.elements.namedItem('name') as HTMLInputElement).value = p.utm_campaign
                        } catch {
                          toast.error('No saved preset in this browser')
                        }
                      }}
                    >
                      Import last UTM preset
                    </Button>
                    <div className="grid grid-cols-2 gap-3">
                      <label>
                        Spend
                        <Input type="number" step="0.01" min="0" name="budget" />
                      </label>
                      <label>
                        Currency
                        <Input name="currency" defaultValue="USD" pattern="[A-Z]{3}" required />
                      </label>
                    </div>
                    <label>
                      Starts · local time
                      <Input name="start" type="datetime-local" />
                    </label>
                    <label>
                      Ends · local time
                      <Input name="expires" type="datetime-local" />
                    </label>
                    <label>
                      After expiry
                      <NativeSelect className="w-full" name="end">
                        <option value="">Close campaign</option>
                        {options}
                      </NativeSelect>
                    </label>
                    <label>
                      Goal
                      <Input name="goal" defaultValue="Signup" required />
                    </label>
                    <label>
                      Variant B
                      <NativeSelect className="w-full" name="variant">
                        <option value="">No experiment</option>
                        {options}
                      </NativeSelect>
                    </label>
                    <div className="grid grid-cols-2 gap-3">
                      <label>
                        B traffic %<Input type="number" defaultValue="50" name="weight" min="1" max="99" required />
                      </label>
                      <label>
                        Planned visits
                        <Input type="number" defaultValue="1000" name="sample" min="1" required />
                      </label>
                    </div>
                  </>
                )}
                {tool === 'workflow' && (
                  <Builder
                    dry={(definition: string) => run('dry', { kind: tool, link, name: 'Preview', definition })}
                  />
                )}
                {tool === 'site' && (
                  <>
                    <label>
                      Retention in days
                      <Input type="number" name="retention" min="1" max="365" defaultValue="90" required />
                    </label>
                    <label>
                      Exclude event labels
                      <Input name="exclude" placeholder="staff, test" />
                    </label>
                    <p className={muted}>
                      Sends site ID, random event ID, event type, label, consent and referring hostname. The collector
                      adds device class and country when available.
                    </p>
                  </>
                )}
                {tool === 'plugins' && (
                  <>
                    <Input placeholder="Search catalog" onChange={(e) => filter(e.target.value)} />
                    {catalog
                      .filter((p) => p.name.toLowerCase().includes(query.toLowerCase()))
                      .map((p) => (
                        <Button
                          variant="outline"
                          size="content"
                          type="button"
                          className={line + ' rounded-lg border p-3'}
                          key={p.name}
                          onClick={() => {
                            sign('')
                            change(JSON.stringify(p, null, 2))
                          }}
                        >
                          <strong>{p.name}</strong>
                          {p.colors?.slice(0, 4).map((c) => (
                            <span className="size-4 rounded-full" key={c} style={{ background: c }} />
                          ))}
                          <span className={muted}>
                            Linkify · {p.kind} · v{p.version}
                          </span>
                        </Button>
                      ))}
                    {data.community
                      .filter((p) => p.design.name.toLowerCase().includes(query.toLowerCase()))
                      .map((p) => (
                        <div className={box} key={p.signature}>
                          <strong>
                            {p.design.name} · v{p.design.version}
                          </strong>
                          <span>Community · {p.publisher} · Operator reviewed</span>
                          <p>{p.release}</p>
                          <a href={p.abuse} rel="noreferrer" target="_blank">
                            Report abuse
                          </a>
                          <Button
                            type="button"
                            onClick={() => {
                              change(JSON.stringify(p.design, null, 2))
                              sign(p.signature)
                            }}
                          >
                            Preview package
                          </Button>
                        </div>
                      ))}
                    <label>
                      Package manifest · {signature ? 'Verified publisher' : 'Local design'}
                      <Textarea
                        className={field + ' font-mono'}
                        rows={10}
                        value={def}
                        onChange={(e) => {
                          sign('')
                          change(e.target.value)
                        }}
                      />
                    </label>
                    <label>
                      <Checkbox required name="allow" /> Allow this design in this workspace. A newer version replaces
                      the installed preset.
                    </label>
                  </>
                )}
                <Button disabled={busy}>
                  {tool === 'workflow'
                    ? 'Save paused workflow'
                    : tool === 'plugins'
                      ? 'Install design'
                      : tool === 'site'
                        ? 'Get DNS challenge'
                        : 'Create'}
                </Button>
              </form>
            )}
          </div>
          {items}
        </div>
      )}
    </section>
  )
}
function Copy({ path }: { path: string }) {
  return (
    <div className={line}>
      <Input className="min-w-0 flex-1" readOnly value={location.origin + path} />
      <Button
        variant="outline"
        onClick={() => navigator.clipboard.writeText(location.origin + path).then(() => toast.success('Copied'))}
      >
        Copy
      </Button>
    </div>
  )
}
function Stats({ a, org }: { a: Row; org: string }) {
  const [stats, set] = useState<Row>(),
    [dimension, group] = useState('source')
  const load = () =>
    call(org, 'stats', { id: a.id })
      .then(set)
      .catch((e) => toast.error(e.message))
  useEffect(() => {
    void load()
    const timer = setInterval(load, 30000)
    return () => clearInterval(timer)
  }, [a.id, org])
  if (!stats) return <p>Loading totals…</p>
  const c = stats.counts,
    m = metrics(c, a.config.budget),
    campaign = a.kind === 'campaign'
  const by: Record<string, number> = Object.create(null)
  for (const r of stats.groups) {
    const key = (r[dimension] || 'Unknown') + ' · ' + r.kind
    by[key] = (by[key] || 0) + r.n
  }
  return (
    <>
      <div className="grid grid-cols-2 gap-3">
        {Object.entries(
          campaign
            ? {
                Impressions: c.impression || 0,
                Visits: m.visits,
                Conversions: m.conversions,
                Revenue: c.revenue ?? '—',
                'Cost per conversion': m.cost,
                ROI: m.roi,
              }
            : { Views: c.view || 0, Conversions: c.conversion || 0, Custom: c.custom || 0 },
        ).map(([k, v]) => (
          <div key={k} className="rounded-lg bg-muted p-3">
            <p className={muted}>{k}</p>
            <strong className="text-xl">{v}</strong>
          </div>
        ))}
      </div>
      {campaign &&
        a.config.variant &&
        ['A', 'B'].map((v) => {
          const values: Record<string, number> = {}
          for (const row of stats.groups.filter((r: Row) => r.variant === v))
            values[row.kind] = (values[row.kind] || 0) + row.n
          const part = metrics(values)
          return (
            <p key={v}>
              {v} · {part.conversions} conversions / {part.visits} visits · 95% interval {part.interval}
            </p>
          )
        })}
      {campaign && (
        <p className={muted}>
          95% conversion interval · {m.interval}. Estimates assume one independent outcome per visit. No winner
          selected.
        </p>
      )}
      <NativeSelect
        aria-label="Group events"
        value={dimension}
        onChange={(e) => group(e.target.value)}
        className="w-full"
      >
        {(campaign ? ['source', 'variant', 'day'] : ['source', 'event', 'device', 'country', 'day']).map((v) => (
          <option key={v}>{v}</option>
        ))}
      </NativeSelect>
      {Object.entries(by)
        .slice(0, 12)
        .map(([k, v]) => (
          <div key={k}>
            <div className="flex justify-between">
              <span>{k}</span>
              <strong>{v}</strong>
            </div>
            <div
              className="mt-1 h-1 rounded bg-primary"
              style={{ width: (100 * v) / Math.max(...Object.values(by)) + '%' }}
            />
          </div>
        ))}
      <Button variant="outline" onClick={() => download(stats)}>
        Export aggregates
      </Button>
      {campaign && (
        <details>
          <summary>Conversion API & test console</summary>
          <p className="my-3">Keep this token on your server. Test events count toward totals.</p>
          <code>{a.config.token}</code>
          <form
            className="mt-4 grid gap-2"
            onSubmit={async (e) => {
              e.preventDefault()
              try {
                const r = await call(org, 'ingest', {
                  id: a.id,
                  token: a.config.token,
                  ...Object.fromEntries(new FormData(e.currentTarget)),
                })
                toast.success(r.accepted ? 'Recorded' : 'Duplicate ignored')
                await load()
              } catch {
                toast.error('Campaign unavailable')
              }
            }}
          >
            <Input name="eventId" placeholder="Unique event ID" required />
            <NativeSelect className="w-full" name="kind">
              <option>conversion</option>
              <option>impression</option>
            </NativeSelect>
            <NativeSelect name="source" aria-label="Channel" className="w-full">
              <option value="">{a.config.source}</option>
              <option>qr</option>
              <option>bio</option>
            </NativeSelect>
            <NativeSelect name="variant" className="w-full">
              <option>A</option>
              {a.config.variant && <option>B</option>}
            </NativeSelect>
            <Input name="revenue" type="number" step=".01" placeholder="Revenue" />
            <label>
              <Checkbox name="consent" value="yes" required /> Consent confirmed
            </label>
            <Button>Record event</Button>
          </form>
        </details>
      )}
    </>
  )
}
function Health({ org, data, run }: { org: string; data: Data; run: (action: string, d: Row) => Promise<boolean> }) {
  const { ask } = useDecision()
  const [days, change] = useState(180),
    [list, set] = useState<Row[]>([]),
    [all, show] = useState(false)
  useEffect(() => {
    if (days > 0 && days <= 3650)
      call(org, 'health', { days })
        .then(set)
        .catch((e) => toast.error(e.message))
  }, [org, days])
  return (
    <>
      <div className={line}>
        <label>
          Inactivity window in days
          <Input type="number" min="1" max="3650" value={days} onChange={(e) => change(Number(e.target.value))} />
        </label>
        <label>
          <Checkbox checked={all} onCheckedChange={(checked) => show(checked === true)} /> Include reviewed and healthy
          links
        </label>
      </div>
      <p>
        What uses this link? Counts cover visible managed assets. Printed copies and unobserved external references may
        still exist. Review changes in Operations before retiring a link.
      </p>
      {list.map((l) => {
        const flags = [
          l.copies > 1 && 'Duplicate destination',
          l.failures > 0 && 'Failed checks',
          l.backup && 'On backup',
          l.unassigned && 'Missing owner',
          l.unused && 'Inactive',
          l.uses?.includes('(ended)') && 'Ended campaign',
        ].filter(Boolean)
        const reviewed = data.assets.find((a) => a.kind === 'dismiss' && a.link === l.id)
        if (!all && (reviewed || !flags.length)) return null
        return (
          <article className={box} key={l.id}>
            <div className={line}>
              <strong>/{l.code}</strong>
              {flags.join(' · ') || 'No flags'}
              {l.unused === null && ' · Traffic unavailable'}
            </div>
            <p>
              {l.prints} QR placements · {l.pages} bio pages · {l.uses || 'No other managed references found'}
            </p>
            <div className={line}>
              <a className="text-primary" href={'/dashboard/workspaces?' + new URLSearchParams({ org, id: l.id })}>
                Inspect link
              </a>
              {reviewed ? (
                <Button variant="outline" onClick={() => run('delete', { id: reviewed.id })}>
                  Reopen · {reviewed.name}
                </Button>
              ) : (
                <Button
                  variant="outline"
                  onClick={async () => {
                    const name = await ask({
                      title: 'Dismiss health issue',
                      action: 'Dismiss',
                      field: { label: 'Reason for dismissal', required: true },
                    })
                    if (name) void run('create', { kind: 'dismiss', name, link: l.id })
                  }}
                >
                  Dismiss
                </Button>
              )}
            </div>
          </article>
        )
      })}
      <p className={muted}>End of review queue</p>
    </>
  )
}
function Builder({ dry }: { dry: (definition: string) => unknown }) {
  const [w, set] = useState<Row>({
    version: 2,
    trigger: 'clicks',
    threshold: 10000,
    condition: 'any',
    repeat: 0,
    steps: [{ effect: 'notify', wait: 0, when: 'any' }],
  })
  const [raw, edit] = useState(''),
    [canvas, view] = useState(true)
  const patch = (d: Row) => set({ ...w, ...d })
  const json = JSON.stringify(w, null, 2)
  const states = ['any', 'active', 'paused']
  return (
    <>
      <input type="hidden" name="definition" value={json} />
      <NativeSelect
        aria-label="Recipe"
        className="w-full"
        value=""
        onChange={(e) => {
          const [, trigger, threshold, effect] = recipes[Number(e.target.value)]
          patch({ trigger, threshold, steps: [{ effect, when: 'any', wait: 0 }] })
        }}
      >
        <option value="" disabled>
          Start with a recipe
        </option>
        {recipes.map(([name], i) => (
          <option key={name} value={i}>
            {name}
          </option>
        ))}
      </NativeSelect>
      <div className={line}>
        <Button type="button" variant="outline" onClick={() => view(!canvas)}>
          {canvas ? 'List editor' : 'Visual editor'}
        </Button>
        <Button type="button" variant="outline" onClick={() => dry(json)}>
          Dry run
        </Button>
      </div>
      <div className={canvas ? 'grid grid-cols-1 gap-3 rounded-xl bg-muted p-4' : 'grid grid-cols-1 gap-3'}>
        <label>
          Trigger
          <NativeSelect value={w.trigger} onChange={(e) => patch({ trigger: e.target.value })} className="w-full">
            {['clicks', 'failure', 'expiry', 'spike', 'departure', 'ended', 'inactive'].map((k) => (
              <option key={k}>{k}</option>
            ))}
          </NativeSelect>
        </label>
        <label>
          Threshold · count or days
          <Input
            type="number"
            required
            min="1"
            value={w.threshold}
            onChange={(e) => patch({ threshold: Number(e.target.value) })}
          />
        </label>
        <label>
          Link status
          <NativeSelect className="w-full" value={w.condition} onChange={(e) => patch({ condition: e.target.value })}>
            {states.map((k) => (
              <option key={k}>{k}</option>
            ))}
          </NativeSelect>
        </label>
        {w.steps.map((s: Row, i: number) => {
          const update = (d: Row) =>
            patch({ steps: w.steps.map((step: Row, j: number) => (i === j ? { ...step, ...d } : step)) })
          const move = (j: number) => {
            const steps = w.steps.slice()
            steps.splice(i, 1)
            steps.splice(j, 0, s)
            patch({ steps })
          }
          return (
            <div key={i} className="grid gap-2">
              {canvas && <ArrowDown className="mx-auto size-5 text-primary" />}
              <div className={canvas ? box : 'grid gap-2 border-t pt-2'}>
                <div className={line}>
                  Step {i + 1}
                  <Button type="button" variant="ghost" aria-label="Move up" disabled={!i} onClick={() => move(i - 1)}>
                    <ArrowUp />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    aria-label="Move down"
                    disabled={i === w.steps.length - 1}
                    onClick={() => move(i + 1)}
                  >
                    <ArrowDown />
                  </Button>
                  {w.steps.length > 1 && (
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={() => patch({ steps: w.steps.filter((_: Row, j: number) => j !== i) })}
                    >
                      Remove
                    </Button>
                  )}
                </div>
                <label>
                  Run when
                  <NativeSelect className="w-full" value={s.when} onChange={(e) => update({ when: e.target.value })}>
                    {states.map((k) => (
                      <option key={k}>{k}</option>
                    ))}
                  </NativeSelect>
                </label>
                <NativeSelect
                  aria-label="Action"
                  className="w-full"
                  value={s.effect}
                  onChange={(e) => update({ effect: e.target.value })}
                >
                  {['notify', 'webhook', 'propose', 'reassign'].map((k) => (
                    <option key={k}>{k}</option>
                  ))}
                </NativeSelect>
                {s.effect === 'propose' && (
                  <Input
                    placeholder="Proposed destination"
                    required
                    type="url"
                    value={s.destination || ''}
                    onChange={(e) => update({ destination: e.target.value })}
                  />
                )}
                <label>
                  Wait before next step · minutes
                  <Input
                    type="number"
                    value={s.wait || 0}
                    min="0"
                    onChange={(e) => update({ wait: Number(e.target.value) })}
                  />
                </label>
              </div>
            </div>
          )
        })}
        <Button
          type="button"
          variant="outline"
          disabled={w.steps.length >= 8}
          onClick={() => patch({ steps: [...w.steps, { effect: 'notify', wait: 0, when: 'any' }] })}
        >
          Add step
        </Button>
      </div>
      <label>
        Repeat every N days · 0 runs once
        <Input
          type="number"
          min="0"
          max="365"
          value={w.repeat || 0}
          onChange={(e) => patch({ repeat: Number(e.target.value) })}
        />
      </label>
      <p>
        {w.trigger} · {w.threshold} → {w.steps.map((s: Row) => s.effect).join(' → ')}
      </p>
      <details>
        <summary>Import or export JSON</summary>
        <Textarea
          className={field + ' font-mono'}
          rows={8}
          value={raw || json}
          onChange={(e) => edit(e.target.value)}
        />
        <Button
          type="button"
          onClick={() => {
            try {
              const v = JSON.parse(raw)
              if (Number(v.version) === 1) v.steps = [{ effect: v.effect || 'notify', destination: v.destination }]
              if (
                ![1, 2].includes(Number(v.version)) ||
                !Array.isArray(v.steps) ||
                !v.steps.length ||
                v.steps.length > 8 ||
                !v.steps.every((s: Row) => typeof s?.effect === 'string') ||
                !Number.isFinite(Number(v.threshold)) ||
                typeof v.trigger !== 'string'
              )
                throw Error()
              set({ ...v, version: 2, condition: v.condition || 'any' })
              edit('')
            } catch {
              toast.error('Invalid workflow')
            }
          }}
        >
          Load definition
        </Button>
      </details>
    </>
  )
}
