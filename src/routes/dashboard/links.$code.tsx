import { DeleteLinksDialog } from '~/components/delete-links-dialog'
import { lazy, Suspense } from 'react'
import { CopyLink, ShareLink, SiteIcon } from '~/components/link-tools'
import { DashboardSkeleton } from '~/components/route-status'
import { ClientOnly, Link, createFileRoute, useNavigate, useRouteContext, useRouter } from '@tanstack/react-router'
import { useEffect, useRef, useState } from 'react'
import {
  ArrowLeft,
  Bot,
  ChevronRight,
  Download,
  ExternalLink,
  EyeOff,
  Lock,
  MousePointer2,
  Pencil,
  QrCode,
  User,
} from 'lucide-react'
import { toast } from 'sonner'
import { deleteLink, getClickLog, getLinkStats } from '~/lib/links'
import { CLICK_OUTCOMES, type ClickOutcome, type NamedCount } from '~/lib/click-stats'
import { countryLabel, percentLabel, referrerLabel } from '~/lib/click-labels'
import type { ClickLogFilter } from '~/lib/click-log'
import { Checkbox } from '~/components/ui/checkbox'
import { Badge } from '~/components/ui/badge'
import { Button } from '~/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '~/components/ui/table'
import { NotFound, RouteError } from '~/components/route-status'
import { TrafficChart } from '~/components/ui/chart'
import { LocalTime } from '~/components/local-time'
import { Select } from '~/components/ui/select'
import { Segmented } from '~/components/ui/segmented'
import { LinkSettings } from '~/components/link-details'
import { LinkEditorSheet } from '~/components/link-form'
import { LinkQrDialog } from '~/components/link-qr-dialog'
import { Panel } from '~/components/page-header'
import { StatusBadge, displayUrl, linkState } from '~/components/link-status'
import { cn } from '~/lib/utils'

const TrafficMap = lazy(() => import('~/components/traffic-map').then((module) => ({ default: module.TrafficMap })))
const RANGES = [
  { label: '7d', days: 7 },
  { label: '30d', days: 30 },
  { label: '90d', days: 90 },
  { label: '1y', days: 365 },
]

export const Route = createFileRoute('/dashboard/links/$code')({
  loader: async ({ params }) => ({ stats: await getLinkStats({ data: { code: params.code, days: 30 } }) }),
  pendingComponent: DashboardSkeleton,
  pendingMs: 200,
  component: AnalyticsPage,
  notFoundComponent: () => (
    <NotFound title="Link not found" text="It doesn’t exist, or it belongs to someone whose links you can’t see." />
  ),
  errorComponent: RouteError,
})

const OUTCOME_LABELS: Record<ClickOutcome, string> = {
  redirected: 'Redirected',
  fallback: 'Sent to fallback URL',
  blocked: 'Blocked (link inactive)',
  password_failed: 'Wrong password',
}

function AnalyticsPage() {
  const router = useRouter()
  const navigate = useNavigate()
  const { user } = useRouteContext({ from: '/dashboard' })
  const readOnly = user.role === 'guest'
  const initial = Route.useLoaderData()
  const { code } = Route.useParams()
  const [deleting, setDeleting] = useState(false)
  const [tab, setTab] = useState('overview')
  const [compareRequested, setCompare] = useState(false)
  const generation = useRef(0)
  const [days, setDays] = useState(30)
  const [data, setData] = useState(initial.stats)
  const [loading, setLoading] = useState(false)
  const [editorOpen, setEditorOpen] = useState(false)
  const [qrFor, setQrFor] = useState<string | null>(null)

  // A reload (after an edit, or a rename to a new code) starts again from the loader's 30-day window.
  useEffect(() => {
    generation.current++
    setLoading(false)
    setData(initial.stats)
    setDays(30)
  }, [initial.stats])

  const { link, series, byCountry, byReferrer, byBrowser, byOs, byDevice, human, bots, uniqueVisitors, outcomes } = data
  const total = human + bots
  const state = linkState(link)

  const previous = series.reduce((sum, p) => sum + p.previous, 0)
  const compare = compareRequested && previous > 0
  const delta = previous ? Math.round(((total - previous) / previous) * 100) : null

  async function changeRange(d: number) {
    const current = ++generation.current
    setLoading(true)
    try {
      const result = await getLinkStats({ data: { code, days: d } })
      if (current === generation.current) {
        setDays(d)
        setData(result)
      }
    } catch {
      if (current === generation.current) toast.error('Unable to load this range. Try again.')
    } finally {
      if (current === generation.current) setLoading(false)
    }
  }

  function onSaved(saved: typeof link) {
    if (saved.code !== code) navigate({ to: '/dashboard/links/$code', params: { code: saved.code }, replace: true })
    else router.invalidate()
  }

  async function onDelete() {
    await deleteLink({ data: { id: link.id } })
    toast.success('Link deleted')
    navigate({ to: '/dashboard' })
  }

  const labelled = (rows: NamedCount[], label = (name: string | null) => name ?? 'Unknown') =>
    rows.map((r) => ({ label: label(r.name), count: r.count }))

  return (
    <div className="grid grid-cols-1 gap-6">
      <Link
        to="/dashboard"
        className="inline-flex w-fit items-center gap-1.5 rounded-sm text-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
      >
        <ArrowLeft className="size-4" /> Links
      </Link>

      <header className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="grid min-w-0 gap-2">
          <div className="flex min-w-0 flex-wrap items-baseline gap-2">
            <h1 className="truncate font-mono text-3xl font-medium tracking-tight">/{link.code}</h1>
            <StatusBadge state={state} plain />
            {link.passwordProtected && (
              <Badge variant="outline" className="gap-1 rounded-full font-medium text-muted-foreground">
                <Lock className="size-3" /> Password
              </Badge>
            )}
            {link.privacyEnabled && (
              <Badge variant="outline" className="gap-1 rounded-full font-medium text-muted-foreground">
                <EyeOff className="size-3" /> Privacy mode
              </Badge>
            )}
          </div>
          {link.title && <p className="text-sm font-medium">{link.title}</p>}
          <a
            href={link.url}
            target="_blank"
            rel="noreferrer"
            title={link.url}
            className="flex min-w-0 items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground hover:underline"
          >
            <span aria-hidden className="shrink-0 text-muted-foreground/60">
              ↳
            </span>
            <span className="truncate">{displayUrl(link.url)}</span>
            <ExternalLink className="size-3 shrink-0" />
          </a>
          <p className="text-xs text-muted-foreground">
            Created <LocalTime value={link.createdAt} dateOnly />
            {link.clickCount !== total && <> · {link.clickCount.toLocaleString('en-US')} all-time clicks</>}
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2 max-sm:[&_button]:h-10 max-sm:[&_button]:min-w-0 max-sm:[&_button]:px-2">
          <CopyLink primary code={link.code} />
          <ShareLink code={link.code} />
          <Button variant="outline" className="bg-card" aria-label="QR code" onClick={() => setQrFor(link.code)}>
            <QrCode />
            <span>
              QR<span className="hidden sm:inline"> code</span>
            </span>
          </Button>
          {!readOnly && (
            <Button variant="outline" className="bg-card" onClick={() => setEditorOpen(true)}>
              <Pencil />{' '}
              <span>
                Edit<span className="hidden sm:inline"> link</span>
              </span>
            </Button>
          )}
        </div>
      </header>

      <div className="flex flex-wrap items-end justify-between gap-3 sm:border-b">
        <div
          role="group"
          aria-label="Analytics section"
          className="flex w-full gap-5 max-sm:border-b sm:w-auto sm:flex-1 sm:gap-8"
        >
          {Object.entries({ overview: 'Overview', log: 'Click log', settings: 'Details' }).map(([key, title]) => (
            <Button
              variant="ghost"
              size="content"
              key={key}
              aria-pressed={tab === key}
              onClick={() => setTab(key)}
              className="-mb-px flex-1 sm:flex-none rounded-none cursor-pointer border-0 border-b-2 border-transparent py-2.5 text-sm font-medium whitespace-nowrap text-muted-foreground hover:text-foreground aria-pressed:border-b-primary aria-pressed:text-primary"
            >
              {title}
            </Button>
          ))}
        </div>
        {tab === 'overview' && (
          <Segmented
            label="Date range"
            className="max-sm:w-full sm:mb-1"
            value={days}
            onChange={changeRange}
            options={RANGES.map((r) => ({ value: r.days, label: r.label }))}
          />
        )}
      </div>
      {tab === 'overview' && (
        <div aria-busy={loading} className={cn('grid grid-cols-1 gap-4 transition-opacity', loading && 'opacity-60')}>
          <section
            aria-label="Clicks over time"
            className="min-w-0 rounded-2xl border bg-card px-4 py-5 sm:px-7 sm:py-6"
          >
            <h2 className="sr-only">Clicks over time</h2>
            <div className="mb-4 flex flex-wrap items-start gap-x-6 gap-y-2 max-sm:justify-between sm:gap-x-12">
              <div className="grid gap-1">
                <LegendDot color="var(--brand-ink)" label={`Clicks, last ${days} days`} />
                <b className="text-3xl font-semibold tracking-tight tabular-nums sm:text-4xl">
                  {total.toLocaleString('en-US')}
                </b>
                <span className="text-sm text-muted-foreground">
                  {delta !== null && (
                    <>
                      <b
                        className={cn(
                          'font-semibold',
                          previous >= 100 && delta >= 10
                            ? 'text-brand-ink'
                            : previous >= 100 && delta <= -10
                              ? 'text-destructive'
                              : 'text-foreground',
                        )}
                      >
                        {delta > 0 ? '↑ ' : delta < 0 ? '↓ ' : ''}
                        {Math.abs(delta)}%
                      </b>{' '}
                      vs previous {days} days
                    </>
                  )}
                </span>
              </div>
              <div className="grid gap-1">
                <span className="text-sm font-medium">Unique visitors</span>
                <b className="text-2xl font-semibold tracking-tight tabular-nums sm:text-3xl">
                  {uniqueVisitors.toLocaleString('en-US')}
                </b>
              </div>
            </div>
            <div className="mb-4 flex flex-wrap items-center justify-end gap-2 text-sm text-muted-foreground empty:hidden">
              {previous > 0 && (
                <label className="flex cursor-pointer items-center gap-2">
                  <Checkbox checked={compare} onCheckedChange={() => setCompare(!compare)} />
                  Show previous period
                  {compare && <span className="w-5 border-t-2 border-dashed" />}
                </label>
              )}
            </div>
            {series.every((p) => p.count === 0 && (!compare || !p.previous)) ? (
              <Empty text="No clicks yet. Share the link or choose a longer range." />
            ) : (
              <TrafficChart changedDays={data.changedDays} key={days} series={series} compare={compare} />
            )}
            <div className="mt-5 grid gap-2 border-t pt-4 text-sm">
              <div className="flex flex-wrap justify-between gap-2">
                <span>
                  Human clicks <b>{human.toLocaleString('en-US')}</b> ({percentLabel(human, total)})
                </span>
                <span>
                  Bot clicks <b>{bots.toLocaleString('en-US')}</b> ({percentLabel(bots, total)})
                </span>
              </div>
            </div>
          </section>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1.65fr_1fr]">
            <BarListCard
              title="Countries"
              total={total}
              countries={byCountry}
              rows={labelled(byCountry, countryLabel)}
            />
            <BarListCard title="Referrers" total={total} rows={labelled(byReferrer, referrerLabel)} />
          </div>
          <details className="group">
            <summary className="flex items-center gap-2 py-2 text-sm font-medium text-muted-foreground">
              <ChevronRight className="size-4 shrink-0 group-open:rotate-90" /> Device and browser details
            </summary>
            <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
              <BarListCard title="Browsers" total={total} rows={labelled(byBrowser)} />
              <BarListCard title="Operating systems" total={total} rows={labelled(byOs)} />
              <BarListCard title="Devices" total={total} rows={labelled(byDevice)} />
            </div>
          </details>

          {outcomes.fallback + outcomes.blocked + outcomes.password_failed === 0 ? null : (
            <Panel
              title="Visit outcomes"
              description="Every visit in this period. Only redirected visits count toward the charts above and the click limit."
              bodyClassName="p-0"
            >
              <dl className="grid grid-cols-2 gap-px bg-border sm:grid-cols-4">
                {CLICK_OUTCOMES.map((o) => (
                  <div key={o} className="grid gap-1 bg-card px-5 py-4">
                    <dt className="text-sm text-muted-foreground">{OUTCOME_LABELS[o]}</dt>
                    <dd className="text-xl font-semibold tracking-tight tabular-nums">
                      {outcomes[o].toLocaleString('en-US')}
                    </dd>
                  </div>
                ))}
              </dl>
            </Panel>
          )}
        </div>
      )}

      {tab === 'settings' && (
        <Panel
          title="Link settings"
          description="How this link behaves for visitors: its schedule, limits, and protection."
          actions={
            !readOnly && (
              <Button variant="outline" size="sm" onClick={() => setEditorOpen(true)}>
                <Pencil /> Edit
              </Button>
            )
          }
        >
          <LinkSettings link={link} className="lg:grid-cols-3 lg:gap-8" />
        </Panel>
      )}

      {tab === 'log' && <ClickLog key={code} code={code} countries={byCountry} />}

      {!readOnly && (
        <LinkEditorSheet
          open={editorOpen}
          onOpenChange={setEditorOpen}
          link={link}
          onSaved={onSaved}
          onShowQr={(l) => setQrFor(l.code)}
          onDelete={() => setDeleting(true)}
        />
      )}
      {!readOnly && deleting && (
        <DeleteLinksDialog target={`/${link.code}`} onClose={() => setDeleting(false)} onDelete={onDelete} />
      )}
      <LinkQrDialog code={qrFor} onClose={() => setQrFor(null)} />
    </div>
  )
}

function LegendDot({ color, label }: { color: string; label: string }) {
  return (
    <span className="flex items-center gap-1.5 text-sm font-medium">
      <span className="size-2 rounded-full" style={{ background: color }} aria-hidden />
      {label}
    </span>
  )
}

function Empty({ text, className }: { text: string; className?: string }) {
  return (
    <div className={cn('flex h-[200px] items-center justify-center text-sm text-muted-foreground', className)}>
      {text}
    </div>
  )
}

interface BarListRow {
  label: string
  count: number
}

/** Labelled horizontal bars; percentages are of `total`, so a top-N list needn't sum to 100%. */
function BarListCard({
  title,
  rows,
  total,
  countries,
}: {
  countries?: NamedCount[]
  title: string
  rows: BarListRow[]
  total: number
}) {
  const [expanded, setExpanded] = useState(false)
  const [highlight, setHighlight] = useState<string>()
  const max = Math.max(...rows.map((r) => r.count), 1)
  return (
    <Panel
      title={title}
      actions={
        rows.length > 6 && (
          <Button
            variant="link"
            size="content"
            className="cursor-pointer text-sm text-primary hover:underline"
            aria-expanded={expanded}
            onClick={() => setExpanded(!expanded)}
          >
            {expanded ? 'Show top six' : `See all ${rows.length}`}
          </Button>
        )
      }
      bodyClassName={cn(
        'p-3',
        countries?.some((row) => row.name) && 'grid items-center gap-2 sm:grid-cols-[1fr_1.08fr]',
      )}
    >
      {countries?.some((row) => row.name) && (
        <ClientOnly fallback={<div className="aspect-[1.5] rounded-lg bg-muted" />}>
          <Suspense fallback={<div className="aspect-[1.5] rounded-lg bg-muted" />}>
            <TrafficMap rows={countries} highlight={highlight} />
          </Suspense>
        </ClientOnly>
      )}
      {rows.length === 0 ? (
        <Empty text="No data yet." className="h-[160px]" />
      ) : (
        <ul className="@container grid max-h-[316px] gap-1 overflow-auto">
          {(expanded ? rows : rows.slice(0, 6)).map((r, i) => (
            <li
              key={i}
              onMouseEnter={() => setHighlight(countries?.[i].name ?? undefined)}
              onMouseLeave={() => setHighlight(undefined)}
              className="relative flex min-h-9 items-center justify-between gap-2 rounded-md px-1 py-1 text-sm"
            >
              <span className="relative flex min-w-0 flex-1 items-center gap-2" title={r.label}>
                {title === 'Referrers' &&
                  (r.label.toLowerCase() === 'direct' ? (
                    <span className="grid size-6 shrink-0 place-items-center rounded-lg border bg-muted">
                      <MousePointer2 aria-hidden className="size-3.5" />
                    </span>
                  ) : (
                    <SiteIcon small url={r.label} />
                  ))}
                <span className="min-w-0 wrap-anywhere">
                  {countries?.[i].name ? (
                    <>
                      <span className="mr-1.5 inline-block w-5 font-mono text-xs text-muted-foreground">
                        {countries[i].name}
                      </span>
                      {r.label.replace(/^\p{Regional_Indicator}{2} /u, '')}
                    </>
                  ) : (
                    r.label
                  )}
                </span>
              </span>
              <span
                className="hidden h-1.5 w-12 shrink-0 @min-[18.5rem]:block overflow-hidden rounded-full bg-secondary"
                aria-hidden
              >
                <span
                  className="block h-full rounded-full bg-primary/75"
                  style={{ width: `${(r.count / max) * 100}%` }}
                />
              </span>
              <span className="relative w-24 shrink-0 text-right font-medium tabular-nums">
                {r.count.toLocaleString('en-US')}
                <span className="ml-2 inline-block w-10 text-right font-normal text-muted-foreground">
                  {percentLabel(r.count, total)}
                </span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  )
}

type ClickLogPage = Awaited<ReturnType<typeof getClickLog>>

function ClickLog({ code, countries }: { code: string; countries: NamedCount[] }) {
  const [filter, setFilter] = useState<ClickLogFilter>({})
  const [clicks, setClicks] = useState<ClickLogPage['clicks']>([])
  const [cursor, setCursor] = useState<ClickLogPage['nextCursor']>(null)
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)

  const request = useRef(0)
  useEffect(() => {
    void load({})
  }, [code])

  async function load(next: ClickLogFilter, after?: ClickLogPage['nextCursor']) {
    setFailed(false)
    const current = ++request.current
    setLoading(true)
    try {
      const page = await getClickLog({ data: { code, ...next, cursor: after ?? undefined } })
      if (current !== request.current) return
      setClicks((prev) => (after ? [...prev, ...page.clicks] : page.clicks))
      setCursor(page.nextCursor)
    } catch {
      if (current === request.current) setFailed(true)
    } finally {
      if (current === request.current) setLoading(false)
    }
  }

  function applyFilter(next: ClickLogFilter) {
    setClicks([])
    setCursor(null)
    setFilter(next)
    void load(next)
  }

  const exportParams = new URLSearchParams()
  if (filter.humansOnly) exportParams.set('humansOnly', 'true')
  if (filter.country !== undefined) exportParams.set('country', filter.country)

  return (
    <Panel
      title="Click log"
      description="Every recorded visit, newest first. Privacy-enabled links, and guest accounts, omit raw IP, city, and user-agent values."
      bodyClassName="p-0"
      actions={
        <>
          <label className="flex h-9 items-center gap-2 rounded-md border bg-background px-3 text-sm shadow-xs">
            <Checkbox
              checked={filter.humansOnly ?? false}
              onCheckedChange={(checked) => applyFilter({ ...filter, humansOnly: checked === true || undefined })}
            />
            Humans only
          </label>
          <Select
            aria-label="Country"
            className="w-44"
            value={filter.country ?? '*'}
            onChange={(e) => applyFilter({ ...filter, country: e.target.value === '*' ? undefined : e.target.value })}
          >
            <option value="*">All countries</option>
            {countries.map((c) => (
              <option key={c.name ?? ''} value={c.name ?? ''}>
                {countryLabel(c.name)}
              </option>
            ))}
          </Select>
          <Button variant="outline" asChild>
            <a href={`/api/links/${encodeURIComponent(code)}/clicks?${exportParams}`} download>
              <Download /> Export CSV
            </a>
          </Button>
        </>
      }
    >
      {failed && (
        <div role="alert" className="flex items-center justify-between p-4 text-sm">
          Couldn’t load visits.
          <Button variant="outline" onClick={() => load(filter)}>
            Retry
          </Button>
        </div>
      )}
      <Table>
        <TableHeader className="bg-muted/40">
          <TableRow className="hover:bg-transparent">
            <TableHead className="pl-5">Time</TableHead>
            <TableHead>IP</TableHead>
            <TableHead>Location</TableHead>
            <TableHead>Referrer</TableHead>
            <TableHead>Client</TableHead>
            <TableHead className="hidden lg:table-cell">User agent</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {clicks.length === 0 && !failed && (
            <TableRow>
              <TableCell colSpan={6} className="py-14 text-center text-muted-foreground">
                {loading
                  ? 'Loading visits…'
                  : filter.humansOnly || filter.country !== undefined
                    ? 'No clicks match these filters.'
                    : 'No clicks yet.'}
              </TableCell>
            </TableRow>
          )}
          {clicks.map((c) => (
            <TableRow key={c.id}>
              <TableCell className="whitespace-nowrap pl-5 text-muted-foreground">
                <LocalTime value={c.timestamp} />
                {c.outcome !== 'redirected' && (
                  <div className="mt-1">
                    <Badge variant="outline" className="rounded-full font-medium">
                      {OUTCOME_LABELS[c.outcome]}
                    </Badge>
                  </div>
                )}
              </TableCell>
              <TableCell className="font-mono text-xs">{c.ip ?? '—'}</TableCell>
              <TableCell className="whitespace-nowrap">
                {[c.city, c.country && countryLabel(c.country)].filter(Boolean).join(', ') || '—'}
              </TableCell>
              <TableCell className="max-w-[140px] truncate">{referrerLabel(c.referrer)}</TableCell>
              <TableCell>
                <div className="flex items-center gap-1.5 whitespace-nowrap">
                  {c.isBot ? (
                    <Bot className="h-3.5 w-3.5 text-orange-500" />
                  ) : (
                    <User className="h-3.5 w-3.5 text-emerald-500" />
                  )}
                  <span>{c.browser ?? 'Unknown'}</span>
                  {c.isBot && (
                    <Badge variant="secondary" className="rounded-full font-medium">
                      bot
                    </Badge>
                  )}
                </div>
                <div className="text-xs text-muted-foreground">{[c.os, c.deviceType].filter(Boolean).join(' · ')}</div>
              </TableCell>
              <TableCell
                className="hidden max-w-[220px] truncate text-xs text-muted-foreground lg:table-cell"
                title={c.userAgent ?? ''}
              >
                {c.userAgent ?? '—'}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {cursor && (
        <div className="flex justify-center border-t p-3">
          <Button variant="outline" size="sm" disabled={loading} onClick={() => load(filter, cursor)}>
            {loading ? 'Loading…' : 'Load more'}
          </Button>
        </div>
      )}
    </Panel>
  )
}
