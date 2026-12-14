import { DashboardSkeleton } from '~/components/route-status'
import { useDecision } from '~/components/confirm-dialog'
import { Checkbox } from '~/components/ui/checkbox'
import { NativeSelect } from '~/components/ui/native-select'
import { LinkImpact } from '~/components/link-impact'
import { StudioSwitch, Features, Chart } from '~/components/workspace-growth'
import { Operations } from '~/components/operations'
import { createFileRoute, Link, useRouter } from '@tanstack/react-router'
import { lazy, Suspense, useEffect, useState, type ReactNode, type FormEvent } from 'react'
import {
  Building2,
  ChevronRight,
  Copy,
  Star,
  History,
  Search,
  ExternalLink,
  Activity,
  Users,
  ArrowLeft,
} from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '~/components/ui/badge'
import { Button } from '~/components/ui/button'
import { Input } from '~/components/ui/input'
import { InputGroup, InputGroupAddon, InputGroupInput } from '~/components/ui/input-group'
import type { workspaceData } from '~/lib/workspace.server'

const QRStudio = lazy(() => import('~/components/qr-studio'))
export const Route = createFileRoute('/dashboard/workspaces')({ component: Workspaces })
type Data = Awaited<ReturnType<typeof workspaceData>>
type Fields = Record<string, string>
type Run = (action: string, data?: Fields) => Promise<void>
const field = 'rounded-md border border-input bg-background px-2 py-2 text-sm max-w-full'
const line = 'flex flex-wrap items-center gap-2'
function Form({
  action,
  run,
  children,
  label,
  extra = {},
}: {
  action: string
  run: Run
  children?: ReactNode
  label: string
  extra?: Fields
}) {
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const values = Object.fromEntries(new FormData(e.currentTarget)) as Fields
    if (values.expires) values.expires = new Date(values.expires).toISOString()
    void run(action, { ...values, ...extra })
  }
  return (
    <form className={line} onSubmit={submit}>
      {children}
      <Button size="sm">{label}</Button>
    </form>
  )
}
function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="grid min-w-0 gap-4 py-5">
      <h2 className="font-semibold">{title}</h2>
      {children}
    </section>
  )
}
function download(name: string, text: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain' }))
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
const date = (v: Date) => new Date(v).toLocaleString()
function Workspaces() {
  const { decide } = useDecision()
  const { user, shortBase } = Route.useRouteContext()
  const [data, setData] = useState<Data>()
  const [loc, setLoc] = useState<{ org: string; id: string; [key: string]: string }>()
  const [incoming, receive] = useState('')
  const router = useRouter()
  const [tab, setTab] = useState('Links')
  function openTab(view: string) {
    setTab(view)
    const params = new URLSearchParams({ org: loc?.org ?? '' })
    if (view === 'QR Studio') params.set('studio', '')
    else if (view !== 'Links') params.set('view', view)
    router.history.replace('/dashboard/workspaces?' + params)
  }
  const features = tab === 'Features' || tab === 'QR Studio'
  const showChart = tab === 'Org chart'
  const [search, setSearch] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [secret, setSecret] = useState('')
  const [saved, setSaved] = useState<string[]>([])
  const [recent, setRecent] = useState<string[]>([])
  const key = 'workspace:' + user.id
  const prefix = key + ':' + (loc?.org ?? '')
  useEffect(() => {
    try {
      setSaved(JSON.parse(localStorage.getItem(prefix + ':favorites') ?? '[]'))
      const previous: string[] = JSON.parse(localStorage.getItem(prefix + ':recent') ?? '[]')
      const next = loc?.id ? [loc.id, ...previous.filter((id) => id !== loc.id)].slice(0, 20) : previous
      setRecent(next)
      localStorage.setItem(prefix + ':recent', JSON.stringify(next))
    } catch {
      setSaved([])
      setRecent([])
    }
  }, [prefix, loc?.id])
  function favorite(id: string) {
    const next = saved.includes(id) ? saved.filter((x) => x !== id) : [...saved, id]
    setSaved(next)
    localStorage.setItem(prefix + ':favorites', JSON.stringify(next))
  }
  useEffect(() => {
    const params = new URLSearchParams(location.search)
    const shared = new URLSearchParams(location.hash.slice(1)).get('save')
    if (shared && /^https?:\/\//i.test(shared)) {
      receive(shared)
      history.replaceState(history.state, '', location.pathname + location.search)
    }
    const view = params.get('view')
    if (
      view &&
      [
        'Operations',
        'Features',
        'Favorites',
        'Recent',
        'Shared with me',
        'My teams',
        'People & teams',
        'Org chart',
        'Directory',
        'Administration',
      ].includes(view)
    )
      setTab(view)
    if (params.has('studio')) setTab('QR Studio')
    if (params.get('setup') === '1') setTab('Start or join')
    setLoc({ org: params.get('org') ?? '', id: params.get('id') ?? '' })
  }, [key])
  useEffect(() => {
    if (!loc || user.role === 'guest') return
    const controller = new AbortController()
    setError('')
    fetch(
      '/api/workspace?' + new URLSearchParams({ ...loc, features: features ? 'on' : '', chart: showChart ? 'on' : '' }),
      {
        signal: controller.signal,
        cache: 'no-store',
      },
    )
      .then(async (r) => {
        const body = await r.json()
        if (!r.ok) throw Error(body.error)
        if (!controller.signal.aborted) setData(body)
      })
      .catch((e) => {
        if (!controller.signal.aborted) setError(e.message)
      })
    return () => controller.abort()
  }, [loc, showChart, features])
  function go(org = '', id = '') {
    setTab('Links')
    setSecret('')
    setData(undefined)
    setSearch('')
    setLoc({ org, id })
    router.history.replace('/dashboard/workspaces?' + new URLSearchParams({ org, id }))
  }
  if (user.role === 'guest')
    return (
      <p>
        Guest accounts can view shared links on the{' '}
        <Link className="text-primary" to="/dashboard">
          Links page
        </Link>
        .
      </p>
    )
  if (error)
    return (
      <div role="alert">
        {error}{' '}
        <Link to="/dashboard" className="text-primary">
          Go to personal links
        </Link>
      </div>
    )
  if (!data || !loc) return <DashboardSkeleton />
  const { current: w, manage, detail: l } = data
  const org = loc.org
  const run: Run = async (action, values = {}) => {
    if (busy) return
    if (
      action === 'assign' &&
      !(await decide('Change manager', true, 'Change who manages this link? You may lose access.'))
    )
      return
    setBusy(true)
    setSecret('')
    async function send(operation: string, fields: Fields) {
      const res = await fetch('/api/workspace', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ ...loc, ...fields, action: operation }),
      })
      const result = await res.json()
      if (!res.ok) throw Error(result.error)
      return result
    }
    try {
      if (action === 'transfer' || action === 'remove') {
        const { counts } = await send(action === 'transfer' ? 'previewTransfer' : 'previewRemoval', values)
        const note =
          action === 'transfer'
            ? 'The code stays the same. Sign-in becomes required. Click history and placements move with the link. Previous revisions, monitoring and personal guest access are removed.'
            : 'You will take over unassigned links. Team links stay with their teams. Membership, grants and workspace credentials will be removed.'
        if (
          !(await decide(
            action === 'transfer' ? 'Transfer link' : 'Remove member',
            true,
            note +
              '\n\n' +
              Object.entries(counts)
                .map(([k, v]) => k + ' — ' + v)
                .join('\n') +
              '\n\nContinue?',
          ))
        )
          return
        if (action === 'transfer') values.revision = String(counts.revision)
      }
      if (action === 'revoke') {
        const { affected } = await send('previewRevoke', values)
        const summary = affected
          .map((row: { name: string; remaining: string[] }) => row.name + ' — ' + (row.remaining.join(', ') || 'none'))
          .join('\n')
        if (
          !(await decide('Revoke grant', true, 'Revoke this grant? Remaining permissions after revocation\n' + summary))
        )
          return
      }
      if (
        action === 'restore' &&
        !(await decide(
          'Restore revision',
          false,
          'Restore this configuration as a new revision? Current permissions, privacy and password will stay in place.',
        ))
      )
        return
      if (action === 'audience' && values.audience === 'public') {
        if (
          !(await decide(
            'Publish publicly',
            false,
            'Anyone with this URL will be able to follow the link. Publish publicly?',
          ))
        )
          return
        values.confirm = 'yes'
      }
      if (
        action === 'delete' &&
        !(await decide('Delete link', true, 'Permanently delete this link and its analytics?'))
      )
        return
      const result = await send(action, values)
      if (result.org) {
        window.location.assign('/dashboard/workspaces?org=' + encodeURIComponent(result.org))
        return
      }
      if (action === 'export') {
        download('linkify-' + values.format + '.json', JSON.stringify(result, null, 2))
        download(
          (
            { cloudflare: 'worker.mjs', netlify: '_redirects', vercel: 'vercel.json', html: 'index.html' } as Record<
              string,
              string
            >
          )[values.format] ?? 'links.' + values.format,
          result.config,
        )
        return
      }
      if (result.proposal) {
        go(org)
        openTab('Operations')
        toast.success('Publication draft saved. An independent manager must approve it.')
        return
      }
      if (result.id || action === 'delete' || action === 'assign' || action === 'member') go(org, result.id ?? '')
      else setLoc({ ...loc })
      if (result.token || result.secret) setSecret(result.token || result.secret)
      toast.success(action === 'check' ? 'Check complete' : 'Saved')
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  const pages = (key: string, next: string | null) => (
    <div className={line}>
      {loc[key] && (
        <Button variant="ghost" onClick={() => setLoc({ ...loc, [key]: '' })}>
          First page
        </Button>
      )}
      {next && (
        <Button variant="outline" onClick={() => setLoc({ ...loc, [key]: next })}>
          Next page
        </Button>
      )}
    </div>
  )
  const guest = w?.role === 'guest'
  const setup = tab === 'Start or join' && !w
  const tools = data.studio.defaults.operations
  const studio = !guest && data.studio.available && data.studio.enabled
  const pinnedStudio = studio && data.studio.defaults.studio
  const pinned = [
    'Links',
    ...(w && !guest ? ['People & teams'] : []),
    ...(w?.hierarchy && !guest ? ['Org chart'] : []),
    ...(w?.directory && !guest ? ['Directory'] : []),
    ...(pinnedStudio ? ['QR Studio'] : []),
    ...(tools && !guest ? ['Operations'] : []),
    ...(data.preferences?.collections ? ['Favorites', 'Recent'] : []),
  ]
  const more = [
    ...(studio && !pinnedStudio ? ['QR Studio'] : []),
    ...(!tools && !guest ? ['Operations'] : []),
    ...(!data.preferences?.collections ? ['Favorites', 'Recent'] : []),
    ...(w?.multiple && data.roster.some((r) => r.userId === user.id) ? ['My teams'] : []),
    ...(w ? ['Shared with me'] : []),
    ...(manage ? ['Administration'] : []),
  ]
  if (!guest) pinned.push('Features')
  if (tab === 'QR Studio' && !studio && !guest) pinned.push(tab)
  if (more.includes(tab)) pinned.push(tab)
  const valid = setup || !!l || pinned.includes(tab)
  if (!valid)
    return (
      <p>
        View unavailable.{' '}
        <a className="text-primary" href={'/dashboard/workspaces?org=' + encodeURIComponent(org)}>
          Back to links
        </a>
      </p>
    )
  const label = (view: string) =>
    view === 'Links'
      ? 'All links'
      : view === 'People & teams' && !w?.multiple
        ? 'People'
        : view === 'Administration'
          ? 'Workspace admin'
          : view
  const filtered = data.list.filter(
    (x) =>
      (tab !== 'Favorites' || saved.includes(x.id)) &&
      (tab !== 'Recent' || recent.includes(x.id)) &&
      (tab !== 'My teams' || data.roster.some((r) => r.teamId === x.team && r.userId === user.id)) &&
      (tab !== 'Directory' || (x.listed && x.permissions.includes('open'))) &&
      (tab !== 'Shared with me' || (x.permissions.includes('open') && !x.permissions.includes('manage'))) &&
      [x.title, x.code, data.groups.find((g) => g.id === x.team)?.name]
        .join(' ')
        .toLowerCase()
        .includes(search.toLowerCase()),
  )
  if (tab === 'Recent') filtered.sort((a, b) => recent.indexOf(a.id) - recent.indexOf(b.id))
  return (
    <fieldset disabled={busy} className="flex min-w-0 flex-col gap-5 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className={line}>
          {w && (
            <span className="flex size-8 shrink-0 items-center justify-center rounded-lg border bg-card text-foreground shadow-2xs">
              <Building2 className="size-4" />
            </span>
          )}
          <h1 className="min-w-0 wrap-anywhere text-2xl font-semibold tracking-tight sm:text-[1.65rem]">
            {setup ? 'Start or join a team' : (w?.name ?? (tab === 'Links' ? 'History & monitoring' : label(tab)))}
          </h1>
          {w && (
            <Badge variant="secondary" className="capitalize font-normal">
              {w.role}
            </Badge>
          )}
        </div>
      </div>
      {secret && (
        <div className="rounded-lg border border-primary bg-background p-4" role="status">
          Copy this once and keep it private.
          <code className="mx-3 break-all">{secret}</code>
          <Button size="sm" onClick={() => navigator.clipboard.writeText(secret)}>
            Copy
          </Button>
        </div>
      )}
      {l ? (
        <>
          <Button variant="ghost" onClick={() => go(org)}>
            <ArrowLeft />
            All links
          </Button>
          {w && !guest && (
            <form
              className={line}
              onSubmit={(e) => {
                e.preventDefault()
                setLoc({ ...loc, memberAfter: '', person: String(new FormData(e.currentTarget).get('person') || '') })
              }}
            >
              <Input name="person" placeholder="Name or exact email" className="max-w-56" />
              <Button variant="outline">Find recipients</Button>
              {pages('memberAfter', data.memberNext)}
            </form>
          )}
          {!guest && l.perms.includes('view') && (
            <a
              className="w-fit font-medium text-primary"
              href={'/dashboard/workspaces?' + new URLSearchParams({ org, studio: l.code })}
            >
              Open in QR Studio
            </a>
          )}
          {l.perms.includes('edit') && (
            <div className={line}>
              {l.protected && <span>Protected · An independent manager must approve changes.</span>}
              <Button
                variant="outline"
                onClick={() => {
                  setLoc({ ...loc, id: '', initial: l.id })
                  openTab('Operations')
                }}
              >
                Routing, drafts & automation
              </Button>
            </div>
          )}
          {l.perms.includes('edit') && <LinkImpact ids={[l.id]} org={org} />}
          <Inspector data={data} run={run} base={shortBase ?? location.origin} />
        </>
      ) : (
        <>
          {!setup && (
            <nav aria-label="Workspace sections" className="flex items-center gap-x-4 border-b sm:flex-wrap">
              {pinned.map((name, i) => (
                <Button
                  variant="ghost"
                  size="content"
                  key={name}
                  aria-pressed={tab === name}
                  onClick={() => openTab(name)}
                  className={
                    (i < 2 ? 'flex' : 'hidden sm:flex') +
                    ' rounded-none cursor-pointer items-center gap-1.5 whitespace-nowrap border-0 border-b-2 py-3 font-medium ' +
                    (tab === name ? 'border-b-primary text-primary' : 'border-transparent text-muted-foreground')
                  }
                >
                  {name === 'People & teams' && <Users className="size-4" />}
                  {label(name)}
                </Button>
              ))}
              <NativeSelect
                className="ml-auto min-w-0 max-w-36 sm:hidden"
                aria-label="Workspace view"
                value={pinned.slice(0, 2).includes(tab) ? '' : tab}
                onChange={(e) => openTab(e.target.value)}
              >
                <option value="" disabled>
                  More
                </option>
                {[...new Set([...pinned.slice(2), ...more])].map((t) => (
                  <option key={t} value={t}>
                    {label(t)}
                  </option>
                ))}
              </NativeSelect>
              {more.some((t) => t !== tab) && (
                <NativeSelect
                  className="hidden w-28 sm:block"
                  aria-label="More workspace views"
                  value=""
                  onChange={(e) => openTab(e.target.value)}
                >
                  <option value="" disabled>
                    More
                  </option>
                  {more
                    .filter((t) => t !== tab)
                    .map((t) => (
                      <option key={t} value={t}>
                        {label(t)}
                      </option>
                    ))}
                </NativeSelect>
              )}
            </nav>
          )}
          <div className="divide-y rounded-xl border bg-card px-4 sm:px-6">
            {w && !guest && ['People & teams', 'Administration'].includes(tab) && (
              <details
                className="py-3"
                open={!!loc.person || !!loc.memberAfter || !!loc.role || !!loc.team || !!loc.state}
              >
                <summary className="cursor-pointer font-medium text-primary">Find people and filter roles</summary>
                <form
                  className={line + ' py-3'}
                  onSubmit={(e) => {
                    e.preventDefault()
                    setLoc({
                      ...loc,
                      ...(Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>),
                      memberAfter: '',
                    })
                  }}
                >
                  <Input
                    name="person"
                    defaultValue={loc.person}
                    placeholder="Name or exact email"
                    className="max-w-56"
                  />
                  <NativeSelect className="w-full" name="role" aria-label="Filter by role">
                    <option value="">All roles</option>
                    {['owner', 'admin', 'member', 'guest'].map((r) => (
                      <option key={r}>{r}</option>
                    ))}
                  </NativeSelect>
                  {w.multiple && (
                    <NativeSelect className="w-full" name="team" aria-label="Filter by team">
                      <option value="">All teams</option>
                      {data.groups.map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.name}
                        </option>
                      ))}
                    </NativeSelect>
                  )}
                  <NativeSelect className="w-full" name="state" aria-label="Filter by status">
                    <option value="">Any status</option>
                    <option>active</option>
                    <option>suspended</option>
                  </NativeSelect>
                  <Button>Find people</Button>
                  {pages('memberAfter', data.memberNext)}
                </form>
              </details>
            )}
            {tab === 'Administration' && pages('inventoryAfter', data.inventoryNext)}
            {tab === 'QR Studio' && !guest ? (
              <div className="min-w-0 py-5">
                {studio ? (
                  <Suspense fallback={<p>Loading studio…</p>}>
                    <QRStudio
                      org={org}
                      user={user.id}
                      base={shortBase ?? location.origin}
                      initial={new URLSearchParams(location.search).get('studio') ?? ''}
                    />
                  </Suspense>
                ) : (
                  <StudioSwitch data={data} run={run} />
                )}
              </div>
            ) : tab === 'Operations' ? (
              <Operations data={data} initial={loc.initial} />
            ) : tab === 'Features' ? (
              <Features data={data} run={run} />
            ) : tab === 'Org chart' && w?.hierarchy ? (
              <Chart data={data} run={run} />
            ) : setup ? (
              <>
                {data.creation && (
                  <Section title="Start a shared workspace">
                    <p className="max-w-xl text-muted-foreground">
                      Start with one team. Your personal links stay where they are. Add more teams, a directory or an
                      org chart later in Features.
                    </p>
                    {user.twoFactorEnabled ? (
                      <Form action="startTeam" run={run} label="Start team">
                        <Input name="name" required maxLength={120} placeholder="Team name" className="max-w-sm" />
                      </Form>
                    ) : (
                      <Link to="/dashboard/settings" className="text-primary">
                        Enable two-factor authentication in Account settings to start a team.
                      </Link>
                    )}
                  </Section>
                )}
                <Section title="Join with an invitation">
                  <Form action="accept" run={run} label="Join team">
                    <Input name="token" placeholder="Invitation token" required className="max-w-sm" />
                  </Form>
                </Section>
              </>
            ) : tab === 'People & teams' ? (
              <People data={data} run={run} />
            ) : tab === 'Administration' ? (
              <>
                <Section title="Reassign stewardship">
                  <p className="text-muted-foreground">
                    Reassigning changes management access and is recorded in activity. The destination stays private.
                  </p>
                  {data.inventory
                    .filter((x) => x.requested)
                    .map((x) => (
                      <p key={x.id} className="font-medium">
                        Reassignment requested for /{x.code}
                      </p>
                    ))}
                  <Form action="assign" run={run} label="Assign">
                    <NativeSelect className="w-full" required name="id" aria-label="Link to reassign">
                      {data.inventory.map((x) => (
                        <option key={x.id} value={x.id}>
                          {x.requested ? 'Requested · ' : ''}/{x.code} ·{' '}
                          {data.groups.find((g) => g.id === x.team)?.name ??
                            data.members.find((m) => m.id === x.steward)?.name ??
                            'Unassigned'}
                        </option>
                      ))}
                    </NativeSelect>
                    <NativeSelect className="w-full" name="user" aria-label="New steward">
                      {data.members
                        .filter((m) => m.role !== 'guest' && !m.suspended)
                        .map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name}
                          </option>
                        ))}
                    </NativeSelect>
                    <NativeSelect className="w-full" name="team" aria-label="New team">
                      <option value="">Use selected person</option>
                      {data.groups.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))}
                    </NativeSelect>
                  </Form>
                </Section>
                <Section title="Recent activity">
                  {data.audit.map((a, i) => (
                    <div key={i} className="grid gap-1 break-all sm:grid-cols-3">
                      <span>{a.action}</span>
                      <span>
                        {data.members.find((m) => m.id === a.actor)?.name ?? a.actor} · {a.target}
                      </span>
                      <span className="text-muted-foreground">{date(a.at)}</span>
                    </div>
                  ))}
                </Section>
              </>
            ) : (
              <>
                {tab === 'Links' && w && !guest && (
                  <Section title="Create a members-only link">
                    <Form action="create" run={run} label="Shorten">
                      <Input
                        name="url"
                        type="url"
                        required
                        placeholder="Paste a destination URL"
                        defaultValue={incoming}
                        className="min-w-48 flex-1"
                      />
                      <Input name="code" placeholder="Custom code" className="max-w-40" />
                      {data.roster.some((r) => r.userId === user.id && r.role !== 'viewer') && (
                        <NativeSelect
                          className="w-full"
                          name="team"
                          aria-label="Link steward"
                          defaultValue={!w.multiple ? data.groups[0]?.id : undefined}
                        >
                          <option value="">Managed by me</option>
                          {data.groups
                            .filter((g) =>
                              data.roster.some((r) => r.teamId === g.id && r.userId === user.id && r.role !== 'viewer'),
                            )
                            .map((t) => (
                              <option key={t.id} value={t.id}>
                                {t.name}
                              </option>
                            ))}
                        </NativeSelect>
                      )}
                      <Input name="title" placeholder="Title" className="max-w-44" />
                    </Form>
                  </Section>
                )}
                <div className="flex items-center gap-2 py-4">
                  <InputGroup className="max-w-sm bg-background">
                    <InputGroupAddon>
                      <Search aria-hidden />
                    </InputGroupAddon>
                    <InputGroupInput
                      type="search"
                      value={search}
                      onChange={(e) => {
                        setSearch(e.target.value)
                        setLoc({ ...loc, q: e.target.value, after: '' })
                      }}
                      placeholder="Find a link or team…"
                    />
                  </InputGroup>
                  {!w && (
                    <Button asChild variant="outline" size="sm" className="ml-auto">
                      <Link to="/dashboard">New link</Link>
                    </Button>
                  )}
                </div>
                {pages('after', data.next)}
                {filtered.map((x) => (
                  <div key={x.id} className="flex items-center gap-2">
                    <Button
                      variant="ghost"
                      size="content"
                      aria-label={'Favorite /' + x.code}
                      aria-pressed={saved.includes(x.id)}
                      className="size-10 cursor-pointer p-1 text-muted-foreground"
                      onClick={() => favorite(x.id)}
                    >
                      <Star className={saved.includes(x.id) ? 'size-4 fill-amber-400 text-amber-500' : 'size-4'} />
                    </Button>
                    <Button
                      variant="ghost"
                      size="content"
                      className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 py-4 text-left hover:text-primary"
                      onClick={() => go(org, x.id)}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-mono font-medium">/{x.code}</div>
                        <div className="truncate text-muted-foreground">
                          {x.title || data.groups.find((g) => g.id === x.team)?.name}
                        </div>
                      </div>
                      {x.health && (
                        <span className={x.health === 'OK' ? 'text-green-700' : 'text-destructive'}>
                          {x.backup ? 'Backup active' : x.health}
                        </span>
                      )}
                      <span className="text-muted-foreground">
                        {x.status === 'paused' ? 'Paused' : w ? x.audience : 'Personal'}
                      </span>
                      <ChevronRight className="size-4" />
                    </Button>
                  </div>
                ))}
                {!filtered.length && (
                  <p className="py-10 text-center text-muted-foreground">
                    {search ? 'No matching links' : 'No links in this view yet.'}
                  </p>
                )}
                {!guest && tab === 'Links' && (
                  <details className="py-4">
                    <summary className="cursor-pointer font-medium">Portable redirect exports</summary>
                    <p className="my-3 text-muted-foreground">
                      Only simple public redirects are included. Review for sensitive paths and remove obsolete exports
                      when access changes.
                    </p>
                    <div className={line}>
                      {['nginx', 'caddy', 'cloudflare', 'netlify', 'vercel', 'html'].map((format) => (
                        <Button variant="outline" key={format} onClick={() => run('export', { format })}>
                          {format}
                        </Button>
                      ))}
                    </div>
                  </details>
                )}
              </>
            )}
          </div>
        </>
      )}
    </fieldset>
  )
}

type Props = { data: Data; run: Run }
function People({ data, run }: Props) {
  const { members, groups, roster, manage, current, uid } = data
  const [expanded, setExpanded] = useState('')
  const led = groups.filter(
    (g) => manage || roster.some((r) => r.teamId === g.id && r.userId === uid && r.role === 'lead'),
  )
  return (
    <>
      {manage && (
        <Section title="Invite an existing account">
          <Form label="Create invitation" action="invite" run={run}>
            <Input required type="email" placeholder="Account email" name="email" className="max-w-xs" />
            <NativeSelect className="w-full" name="role" aria-label="Invitation role">
              <option>member</option>
              <option>guest</option>
            </NativeSelect>
          </Form>
          {data.pending.map((p) => (
            <div key={p.id} className={line}>
              {p.name} · Pending until {new Date(p.expires).toLocaleDateString()}
              <Button variant="outline" size="sm" onClick={() => run('cancelInvite', { user: p.id })}>
                Cancel invitation
              </Button>
            </div>
          ))}
          <p className="text-muted-foreground">
            {!current?.multiple && 'Members join as viewers of the team. Guests need a separate link grant. '}Send the
            seven-day token privately. The recipient can join in Switch workspace → Start or join a team.
          </p>
        </Section>
      )}
      <Section title="Members">
        {members.map((m) => (
          <div key={m.id} className={line}>
            <span className="mr-auto">
              {m.name} · {m.suspended ? 'Suspended' : m.role}
            </span>
            {current?.role === 'owner' && m.role !== 'guest' && (
              <Form action="member" run={run} extra={{ user: m.id }} label="Set role">
                <NativeSelect aria-label={'Role for ' + m.name} className="w-full" name="role" defaultValue={m.role}>
                  <option>member</option>
                  <option>admin</option>
                  <option>owner</option>
                </NativeSelect>
              </Form>
            )}
            {manage && m.id !== uid && (current?.role === 'owner' || m.role !== 'owner') && (
              <>
                <Button variant="outline" onClick={() => run(m.suspended ? 'resume' : 'suspend', { user: m.id })}>
                  {m.suspended ? 'Resume' : 'Suspend'}
                </Button>
                <Button variant="ghost" onClick={() => run('remove', { user: m.id })}>
                  Review removal
                </Button>
              </>
            )}
          </div>
        ))}
      </Section>
      <Section title={current?.multiple ? 'Teams' : 'Team roles'}>
        {manage && current?.multiple && (
          <Form action="team" run={run} label="Create team">
            <Input name="name" required placeholder="Team name" className="max-w-xs" />
          </Form>
        )}
        {groups.map((g) => (
          <div key={g.id}>
            <Button
              variant="link"
              size="content"
              type="button"
              className="font-medium hover:underline"
              aria-expanded={expanded === g.id}
              onClick={() => setExpanded(expanded === g.id ? '' : g.id)}
            >
              {g.name}
            </Button>
            <p className="my-2 text-muted-foreground">
              {roster
                .filter((r) => r.teamId === g.id && members.some((m) => m.id === r.userId))
                .map((r) => members.find((m) => m.id === r.userId)?.name + ' (' + r.role + ')')
                .join(', ') || 'No members on this page'}
            </p>
            {manage && current?.multiple && (
              <details className="my-2">
                <summary className="cursor-pointer text-primary">Rename team</summary>
                <Form action="renameTeam" run={run} extra={{ team: g.id }} label="Rename">
                  <Input
                    required
                    maxLength={120}
                    className="max-w-xs"
                    name="name"
                    aria-label={'Name for ' + g.name}
                    defaultValue={g.name}
                  />
                </Form>
              </details>
            )}
            {led.includes(g) && (
              <details className="my-3">
                <summary className="cursor-pointer text-primary">Team shortcuts</summary>
                <Form action="teamTools" run={run} extra={{ team: g.id }} label="Save team shortcuts">
                  <label className="py-2">
                    <Checkbox name="tools" defaultChecked={g.tools} /> Pin Operations for this team
                  </label>
                  <label>
                    <Checkbox name="studioPin" defaultChecked={g.studioPin} /> Pin QR Studio when enabled
                  </label>
                </Form>
              </details>
            )}
            {led.includes(g) && (expanded === g.id || groups.length < 10) && (
              <Form run={run} action="teamMember" label="Update team" extra={{ team: g.id }}>
                <NativeSelect className="w-full" name="user" aria-label="Team member">
                  {members
                    .filter((m) => m.role !== 'guest')
                    .map((m) => (
                      <option value={m.id} key={m.id}>
                        {m.name}
                      </option>
                    ))}
                </NativeSelect>
                <NativeSelect className="w-full" name="role" aria-label="Team role">
                  <option>viewer</option>
                  <option>editor</option>
                  <option>lead</option>
                  <option>remove</option>
                </NativeSelect>
              </Form>
            )}
          </div>
        ))}
      </Section>
    </>
  )
}

function Inspector({ data, run, base }: Props & { base: string }) {
  const l = data.detail!
  const { current: w, manage, members, groups } = data
  const can = (p: string) => l.perms.includes(p)
  const name = (id: string | null) => members.find((m) => m.id === id)?.name ?? (id === data.uid ? 'You' : id)
  const audience =
    l.audience === 'public'
      ? 'Anyone with the URL'
      : l.audience === 'members'
        ? 'Organization members and guests with access'
        : 'Selected people and teams'
  const current = l.history[0]?.config as Record<string, unknown>
  const [person, setPerson] = useState(data.uid)
  const teams = data.roster.filter((t) => t.userId === person).map((t) => t.teamId)
  const member = members.find((m) => m.id === person)
  return (
    <div className="divide-y rounded-xl border bg-card px-4 sm:px-6" key={l.id}>
      <Section title={'/' + l.code}>
        <div className={line}>
          {can('open') && (
            <Button asChild variant="outline">
              <a href={'/' + l.code} target="_blank" rel="noreferrer">
                <ExternalLink />
                Open
              </a>
            </Button>
          )}
          <Button
            variant="outline"
            onClick={() => navigator.clipboard.writeText(base + '/' + l.code).then(() => toast.success('Link copied'))}
          >
            <Copy />
            Copy short link
          </Button>
          {w && can('log') && can('export') && (
            <Button asChild variant="outline">
              <a href={'/api/links/' + l.code + '/clicks?org=' + encodeURIComponent(w.id)} download>
                Export visits
              </a>
            </Button>
          )}
          {can('view') && (
            <Button asChild variant="ghost">
              <a href={'/api/qr/' + l.code + (w ? '?org=' + encodeURIComponent(w.id) : '')} download={l.code + '.png'}>
                Download QR
              </a>
            </Button>
          )}
        </div>
        {w && (
          <p className="text-muted-foreground">
            {audience} · Your permissions include {l.perms.join(', ')}
          </p>
        )}
        {l.stats && (
          <p>
            {l.clicks} total clicks · {l.stats.human} human clicks and {l.stats.unique} unique visitors in 30 days ·{' '}
            {l.backupCount} retained backup visits
          </p>
        )}
        {w && can('edit') && !l.protected ? (
          <Form run={run} action="edit" label="Save changes">
            <Input
              type="url"
              required
              name="url"
              defaultValue={l.url ?? ''}
              aria-label="Destination"
              className="min-w-52 flex-1"
            />
            <Input name="title" defaultValue={l.title ?? ''} placeholder="Title" className="max-w-48" />
            <NativeSelect name="status" aria-label="Status" className="w-full" defaultValue={l.status}>
              <option>active</option>
              <option>paused</option>
            </NativeSelect>
          </Form>
        ) : (
          l.url && <p className="break-all text-muted-foreground">{l.url}</p>
        )}
      </Section>
      {w && can('manage') && (
        <>
          <Section title="Sharing">
            <Form action="audience" label="Update audience" run={run}>
              <NativeSelect aria-label="Who can open" className="w-full" name="audience" defaultValue={l.audience}>
                <option value="private">Selected people and teams</option>
                <option value="members">Organization members</option>
                {(manage || can('publish') || l.audience === 'public') && (
                  <option value="public">Anyone with the URL</option>
                )}
              </NativeSelect>
              {w.directory && (
                <label>
                  <Checkbox name="listed" defaultChecked={l.listed} /> List in directory
                </label>
              )}
            </Form>
            <Form run={run} action="grant" label="Grant access">
              <NativeSelect className="w-full" name="recipient" aria-label="Recipient">
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} · {m.role}
                  </option>
                ))}
                {groups.map((g) => (
                  <option value={'team:' + g.id} key={g.id}>
                    Team · {g.name}
                  </option>
                ))}
              </NativeSelect>
              <NativeSelect className="w-full" name="permission" aria-label="Permission">
                {w.role === 'owner' &&
                  data.roles.map((r) => (
                    <option key={r.id} value={'role:' + r.id}>
                      {r.name}
                    </option>
                  ))}
                {[
                  'open',
                  'view',
                  'edit',
                  'manage',
                  ...(w.role === 'owner' ? ['stats', 'log', 'export', 'publish', 'delete'] : []),
                ].map((p) => (
                  <option key={p}>{p}</option>
                ))}
              </NativeSelect>
              <label>
                Until <Input className={field} name="expires" type="datetime-local" />
              </label>
            </Form>
            <p className="text-muted-foreground">
              Opening reveals the destination. Editing includes viewing details. Managing also allows sharing. Guest
              grants require an expiry.
            </p>
            {l.grants.map((g) => (
              <div key={g.id} className={line}>
                <span className="mr-auto">
                  {name(g.userId) ?? groups.find((t) => t.id === g.teamId)?.name} · {g.permission}{' '}
                  {g.expiresAt && 'until ' + date(g.expiresAt)}
                </span>
                <Button size="sm" variant="outline" onClick={() => run('revoke', { grant: g.id })}>
                  Revoke
                </Button>
              </div>
            ))}
            <details>
              <summary className="cursor-pointer font-medium">Why does someone have access?</summary>
              <NativeSelect
                className="my-3"
                aria-label="Inspect member"
                value={person}
                onChange={(e) => setPerson(e.target.value)}
              >
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </NativeSelect>
              {member?.suspended ? (
                'Membership suspended'
              ) : (
                <ul className="list-inside list-disc">
                  {l.steward === person && <li>Steward · manage</li>}
                  {l.team && teams.includes(l.team) && (
                    <li>
                      Responsible team · {data.roster.find((r) => r.teamId === l.team && r.userId === person)?.role}
                    </li>
                  )}
                  {(l.audience === 'public' || (l.audience === 'members' && member?.role !== 'guest')) && (
                    <li>{audience} · open</li>
                  )}
                  {l.grants
                    .filter(
                      (g) =>
                        (g.userId === person || (g.teamId && teams.includes(g.teamId))) &&
                        (!g.expiresAt || new Date(g.expiresAt) > new Date()),
                    )
                    .map((g) => (
                      <li key={g.id}>
                        {groups.find((t) => t.id === g.teamId)?.name ?? 'Direct grant'} · {g.permission}
                        {g.expiresAt && ' until ' + date(g.expiresAt)}
                      </li>
                    ))}
                </ul>
              )}
            </details>
          </Section>
        </>
      )}
      {w && manage && (
        <Section title="Stewardship">
          <p>
            Assigned to {groups.find((t) => t.id === l.team)?.name ?? name(l.steward) ?? 'Organization'}. Reassigning
            changes who manages the link.
          </p>
          {data.inventory
            .filter((x) => x.requested)
            .map((x) => (
              <p key={x.id} className="font-medium">
                Reassignment requested for /{x.code}
              </p>
            ))}
          <Form action="assign" run={run} label="Assign">
            <NativeSelect className="w-full" name="user" aria-label="Steward">
              {members
                .filter((m) => m.role !== 'guest')
                .map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
            </NativeSelect>
            <NativeSelect className="w-full" name="team" aria-label="Responsible team">
              <option value="">Use selected person</option>
              {groups.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </NativeSelect>
          </Form>
        </Section>
      )}
      {can('edit') && (
        <Section title="Version history">
          {l.history.map((v, i) => {
            const config = v.config as Record<string, unknown>
            return (
              <details key={v.revision}>
                <summary className="cursor-pointer">
                  <History className="mr-2 inline size-4 text-primary" />
                  Version {v.revision} {i === 0 ? '· Current' : ''} · {v.reason || 'Created'} ·{' '}
                  {name(v.actor) || 'System'} · {date(v.createdAt)}
                </summary>
                <div className="mt-2 grid gap-2 rounded-md bg-muted p-3">
                  {Object.entries(config)
                    .filter(([k, val]) => i === 0 || JSON.stringify(val) !== JSON.stringify(current[k]))
                    .map(([k, val]) => (
                      <div className="break-all" key={k}>
                        <strong>{k}</strong> {JSON.stringify(val)}
                        {i > 0 && <span className="text-muted-foreground"> → {JSON.stringify(current[k])} now</span>}
                      </div>
                    ))}
                  {i > 0 && can('edit') && !l.protected && (
                    <Button
                      className="w-fit"
                      onClick={() => run('restore', { base: String(l.revision), revision: String(v.revision) })}
                    >
                      Restore version {v.revision}
                    </Button>
                  )}
                </div>
              </details>
            )
          })}
        </Section>
      )}
      {can('manage') && (
        <>
          <Section title="Monitoring and failover">
            {l.monitor && (
              <>
                <div className={line}>
                  <Activity className="size-4 text-primary" />
                  {l.monitor.lastResult ?? 'Waiting for first check'} ·{' '}
                  {l.usingBackup ? 'Backup active' : 'Primary active'} · {l.monitor.failures} consecutive failures
                  <Button variant="outline" onClick={() => run('check')}>
                    Check now
                  </Button>
                  {l.backup && (
                    <Button variant="outline" onClick={() => run('switch')}>
                      Use {l.usingBackup ? 'primary' : 'backup'}
                    </Button>
                  )}
                  {!l.usingBackup && (
                    <Button variant="ghost" onClick={() => run('disable')}>
                      Disable
                    </Button>
                  )}
                </div>
                <p>
                  {new Date(l.monitor.nextCheck) < new Date() ? 'Check due since' : 'Next check due'}{' '}
                  {date(l.monitor.nextCheck)}.{' '}
                  {l.monitor.lastCheck && 'Last checked ' + date(l.monitor.lastCheck) + '.'}{' '}
                  {l.monitor.webhook ? 'Signed webhook enabled.' : ''}
                </p>
              </>
            )}
            {!l.usingBackup && (
              <details>
                <summary className="cursor-pointer text-primary">
                  {l.monitor ? 'Edit monitoring' : 'Enable destination checks'}
                </summary>
                <p className="my-3 text-muted-foreground">
                  The scheduled worker visits public destinations. After three failures it switches to a healthy backup,
                  if configured. Saving replaces any existing webhook and rotates its signing secret.
                </p>
                <Form run={run} action="monitor" label="Save monitoring">
                  <Input
                    type="url"
                    name="backup"
                    className="max-w-xs"
                    defaultValue={l.monitor?.backups[0] ?? ''}
                    placeholder="First backup URL (optional)"
                  />
                  <Input
                    type="url"
                    name="second"
                    className="max-w-xs"
                    defaultValue={l.monitor?.backups[1] ?? ''}
                    placeholder="Second backup URL"
                  />
                  <Input
                    type="url"
                    name="third"
                    className="max-w-xs"
                    defaultValue={l.monitor?.backups[2] ?? ''}
                    placeholder="Third backup URL"
                  />
                  <Input
                    name="expected"
                    defaultValue={l.monitor?.expected ?? ''}
                    placeholder="Expected text (optional)"
                    className="max-w-xs"
                  />
                  <Input type="url" name="webhook" placeholder="Notification webhook (HTTPS)" className="max-w-xs" />
                  <label>
                    <Checkbox name="archive" defaultChecked={l.monitor?.archive ?? false} /> Permit preservation of this
                    public page on the configured archive
                  </label>
                  <label>
                    <Checkbox name="autoReturn" defaultChecked={l.monitor?.autoReturn ?? true} /> Return after two
                    successes
                  </label>
                </Form>
              </details>
            )}
            {l.incidents.map((e) => (
              <p key={e.id}>
                {date(e.createdAt)} · {e.kind}{' '}
                {e.deliveredAt ? '· Delivered' : e.nextAttempt ? '· Attempts ' + e.attempts : ''}
              </p>
            ))}
          </Section>
          <Section title="Where this link is used">
            <Form action="placement" run={run} label="Register placement">
              <Input required name="label" placeholder="Brochure, page or newsletter" className="max-w-xs" />
              <Input required name="owner" placeholder="Responsible person" className="max-w-48" />
              <Input name="quantity" placeholder="Quantity" type="number" min="1" className="max-w-28" />
            </Form>
            {l.places.map((p) => (
              <div className={line} key={p.id}>
                {p.label} · {p.owner} · {date(p.createdAt)} {p.quantity && '× ' + p.quantity}{' '}
                {p.retiredAt ? (
                  'Retired'
                ) : (
                  <Button variant="outline" size="sm" onClick={() => run('retire', { placement: p.id })}>
                    Retire
                  </Button>
                )}
              </div>
            ))}
          </Section>
          {w && !l.protected && can('delete') && (
            <Button variant="destructive" className="w-fit" onClick={() => run('delete')}>
              Delete link
            </Button>
          )}
          {!w && data.all.some((x) => x.role !== 'guest') && (
            <Section title="Move to an organization">
              <Form action="transfer" run={run} label="Review transfer">
                <NativeSelect className="w-full" name="org" aria-label="Organization">
                  {data.all
                    .filter((x) => x.role !== 'guest')
                    .map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.name}
                      </option>
                    ))}
                </NativeSelect>
              </Form>
            </Section>
          )}
        </>
      )}
    </div>
  )
}
