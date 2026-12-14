import { DeleteLinksDialog } from '~/components/delete-links-dialog'
import { lazy, Suspense } from 'react'
import { CopyLink, ShareLink, SiteIcon } from '~/components/link-tools'
import { DashboardSkeleton } from '~/components/route-status'
import { ClientOnly, Link, createFileRoute, useNavigate, useRouteContext, useRouter } from '@tanstack/react-router'
import { useEffect, useRef, useState } from 'react'
import {
  BarChart3,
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
import { Card, CardContent } from '~/components/ui/card'
import { Empty as EmptyBox, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '~/components/ui/empty'
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '~/components/ui/breadcrumb'
import { Tabs, TabsList, TabsTrigger } from '~/components/ui/tabs'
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

  useEffect(() => {
    generation.current++
    setLoading(false)
    setData(initial.stats)
    setDays(30)
  }, [initial.stats])

  const { link, series, byCountry, byReferrer, byBrowser, byOs, byDevice, human, bots, uniqueVisitors, outcomes } = data
  const total = human + bots
  const state = linkState(link)
  const humanPct = total > 0 ? Math.round((human / total) * 100) : 100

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
    <div className="flex flex-col gap-6">
      <Breadcrumb>
        <BreadcrumbList>
          <BreadcrumbItem>
            <BreadcrumbLink asChild>
              <Link to="/dashboard">Links</Link>
            </BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbPage className="font-mono">/{link.code}</BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>

      <header className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="flex min-w-0 flex-col gap-2">
          <div className="flex min-w-0 flex-wrap items-center gap-2.5">
            <SiteIcon url={link.url} />
            <div className="flex min-w-0 flex-col gap-0.5">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="truncate font-mono text-2xl font-semibold tracking-tight sm:text-3xl">/{link.code}</h1>
                <StatusBadge state={state} />
                {link.passwordProtected && (
                  <Badge variant="outline" className="gap-1 font-normal text-muted-foreground">
                    <Lock className="size-3" /> Password
                  </Badge>
                )}
                {link.privacyEnabled && (
                  <Badge variant="outline" className="gap-1 font-normal text-muted-foreground">
                    <EyeOff className="size-3" /> Privacy mode
                  </Badge>
                )}
              </div>
              {link.title && <p className="text-sm font-medium text-foreground">{link.title}</p>}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
            <a
              href={link.url}
              target="_blank"
              rel="noreferrer"
              title={link.url}
              className="inline-flex min-w-0 max-w-full items-center gap-1 text-muted-foreground transition-colors hover:text-foreground hover:underline"
            >
              <span className="truncate">{displayUrl(link.url)}</span>
              <ExternalLink className="size-3 shrink-0" />
            </a>
            <span>·</span>
            <span>
              Created <LocalTime value={link.createdAt} dateOnly />
            </span>
            {link.clickCount !== total && (
              <>
                <span>·</span>
                <span className="tabular-nums">{link.clickCount.toLocaleString('en-US')} all-time clicks</span>
              </>
            )}
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <CopyLink primary code={link.code} />
          <ShareLink code={link.code} />
          <Button variant="outline" size="sm" className="h-9" aria-label="QR code" onClick={() => setQrFor(link.code)}>
            <QrCode data-icon="inline-start" />
            <span>
              QR<span className="hidden sm:inline"> code</span>
            </span>
          </Button>
          {!readOnly && (
            <Button variant="outline" size="sm" className="h-9" onClick={() => setEditorOpen(true)}>
              <Pencil data-icon="inline-start" />
              <span>
                Edit<span className="hidden sm:inline"> link</span>
              </span>
            </Button>
          )}
        </div>
      </header>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:border-b sm:pb-1">
        <Tabs value={tab} onValueChange={setTab} className="max-sm:border-b max-sm:pb-1">
          <TabsList variant="line" aria-label="Analytics section">
            <TabsTrigger value="overview">Overview</TabsTrigger>
            <TabsTrigger value="log">Click log</TabsTrigger>
            <TabsTrigger value="settings">Details</TabsTrigger>
          </TabsList>
        </Tabs>
        {tab === 'overview' && (
          <Segmented
            label="Date range"
            className="max-sm:w-full"
            value={days}
            onChange={changeRange}
            options={RANGES.map((r) => ({ value: r.days, label: r.label }))}
          />
        )}
      </div>

      {tab === 'overview' && (
        <div aria-busy={loading} className={cn('flex flex-col gap-4 transition-opacity', loading && 'opacity-60')}>
          <Card aria-label="Clicks over time" className="gap-0 py-0">
            <h2 className="sr-only">Clicks over time</h2>
            <div className="grid grid-cols-1 gap-px border-b bg-border sm:grid-cols-3">
              <div className="flex flex-col gap-1 bg-card px-5 py-4">
                <LegendDot color="var(--brand-ink)" label={`Clicks (${days}d)`} />
                <div className="flex items-baseline gap-2.5">
                  <b className="text-3xl font-semibold tracking-tight tabular-nums">
                    {total.toLocaleString('en-US')}
                  </b>
                  {delta !== null && (
                    <Badge
                      variant="secondary"
                      className={cn(
                        'font-mono text-[11px] tabular-nums',
                        previous >= 100 && delta >= 10 && 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400',
                        previous >= 100 && delta <= -10 && 'bg-destructive/10 text-destructive',
                      )}
                    >
                      {delta > 0 ? '+' : ''}
                      {delta}%
                    </Badge>
                  )}
                </div>
                {delta !== null && (
                  <span className="text-xs text-muted-foreground">vs previous {days} days</span>
                )}
              </div>
              <div className="flex flex-col gap-1 bg-card px-5 py-4">
                <span className="text-xs font-medium text-muted-foreground">Unique visitors</span>
                <b className="text-3xl font-semibold tracking-tight tabular-nums">
                  {uniqueVisitors.toLocaleString('en-US')}
                </b>
                <span className="text-xs text-muted-foreground">Distinct visitors in range</span>
              </div>
              <div className="flex flex-col justify-between gap-2 bg-card px-5 py-4">
                <span className="text-xs font-medium text-muted-foreground">Traffic quality</span>
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span>
                      Human <b className="tabular-nums">{human.toLocaleString('en-US')}</b> ({percentLabel(human, total)})
                    </span>
                    <span className="text-muted-foreground">
                      Bots <b className="tabular-nums text-foreground">{bots.toLocaleString('en-US')}</b>
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                    <div className="h-full rounded-full bg-brand-ink transition-all" style={{ width: `${humanPct}%` }} />
                  </div>
                </div>
              </div>
            </div>
            <CardContent className="p-5">
              <div className="mb-4 flex flex-wrap items-center justify-end gap-2 text-xs text-muted-foreground empty:hidden">
                {previous > 0 && (
                  <label className="flex cursor-pointer items-center gap-2">
                    <Checkbox checked={compare} onCheckedChange={() => setCompare(!compare)} />
                    <span>Compare previous {days} days</span>
                    {compare && <span className="w-5 border-t-2 border-dashed" />}
                  </label>
                )}
              </div>
              {series.every((p) => p.count === 0 && (!compare || !p.previous)) ? (
                <EmptyBox className="py-12">
                  <EmptyHeader>
                    <EmptyMedia variant="icon">
                      <BarChart3 />
                    </EmptyMedia>
                    <EmptyTitle>No clicks in this period</EmptyTitle>
                    <EmptyDescription>Share the link or select a wider date range.</EmptyDescription>
                  </EmptyHeader>
                </EmptyBox>
              ) : (
                <TrafficChart changedDays={data.changedDays} key={days} series={series} compare={compare} />
              )}
            </CardContent>
          </Card>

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
            <summary className="inline-flex items-center gap-2 rounded-md py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground">
              <ChevronRight className="size-4 shrink-0 transition-transform group-open:rotate-90" />
              <span>Browsers, operating systems & devices</span>
            </summary>
            <div className="mt-3 grid grid-cols-1 gap-4 lg:grid-cols-3">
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
                  <div key={o} className="flex flex-col gap-1 bg-card px-5 py-4">
                    <dt className="text-xs text-muted-foreground">{OUTCOME_LABELS[o]}</dt>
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
                <Pencil data-icon="inline-start" /> Edit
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
    <span className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
      <span className="size-2 rounded-full" style={{ background: color }} aria-hidden />
      {label}
    </span>
  )
}

function Empty({ text, className }: { text: string; className?: string }) {
  return (
    <div className={cn('flex h-[180px] items-center justify-center text-sm text-muted-foreground', className)}>
      {text}
    </div>
  )
}

interface BarListRow {
  label: string
  count: number
}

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
            variant="ghost"
            size="xs"
            className="text-muted-foreground hover:text-foreground"
            aria-expanded={expanded}
            onClick={() => setExpanded(!expanded)}
          >
            {expanded ? 'Show top 6' : `See all ${rows.length}`}
          </Button>
        )
      }
      bodyClassName={cn(
        'p-3',
        countries?.some((row) => row.name) && 'grid items-center gap-3 sm:grid-cols-[1fr_1.08fr]',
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
        <ul className="@container flex max-h-[316px] flex-col gap-0.5 overflow-auto">
          {(expanded ? rows : rows.slice(0, 6)).map((r, i) => (
            <li
              key={i}
              onMouseEnter={() => setHighlight(countries?.[i].name ?? undefined)}
              onMouseLeave={() => setHighlight(undefined)}
              className="relative flex min-h-9 items-center justify-between gap-2 rounded-md px-2 py-1 text-sm transition-colors hover:bg-muted/50"
            >
              <span className="relative flex min-w-0 flex-1 items-center gap-2" title={r.label}>
                {title === 'Referrers' &&
                  (r.label.toLowerCase() === 'direct' ? (
                    <span className="grid size-6 shrink-0 place-items-center rounded-md border bg-muted">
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
                className="hidden h-1.5 w-14 shrink-0 @min-[18.5rem]:block overflow-hidden rounded-full bg-secondary"
                aria-hidden
              >
                <span
                  className="block h-full rounded-full bg-brand-ink/80"
                  style={{ width: `${(r.count / max) * 100}%` }}
                />
              </span>
              <span className="relative w-24 shrink-0 text-right text-xs font-medium tabular-nums">
                {r.count.toLocaleString('en-US')}
                <span className="ml-2 inline-block w-9 text-right font-normal text-muted-foreground">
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
      description="Every recorded visit, newest first. Privacy-enabled links and guest accounts omit raw IP, city, and user-agent values."
      bodyClassName="p-0"
      actions={
        <>
          <label className="flex h-8 cursor-pointer items-center gap-2 rounded-md border bg-background px-2.5 text-xs font-medium shadow-2xs">
            <Checkbox
              checked={filter.humansOnly ?? false}
              onCheckedChange={(checked) => applyFilter({ ...filter, humansOnly: checked === true || undefined })}
            />
            Humans only
          </label>
          <Select
            aria-label="Country"
            className="w-40"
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
          <Button variant="outline" size="sm" asChild>
            <a href={`/api/links/${encodeURIComponent(code)}/clicks?${exportParams}`} download>
              <Download data-icon="inline-start" /> Export CSV
            </a>
          </Button>
        </>
      }
    >
      {failed && (
        <div role="alert" className="flex items-center justify-between border-b p-4 text-sm">
          Couldn’t load visits.
          <Button variant="outline" size="sm" onClick={() => load(filter)}>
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
            <TableRow className="hover:bg-transparent">
              <TableCell colSpan={6} className="py-14 text-center text-sm text-muted-foreground">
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
              <TableCell className="whitespace-nowrap pl-5 text-xs text-muted-foreground">
                <LocalTime value={c.timestamp} />
                {c.outcome !== 'redirected' && (
                  <div className="mt-1">
                    <Badge variant="outline" className="font-normal">
                      {OUTCOME_LABELS[c.outcome]}
                    </Badge>
                  </div>
                )}
              </TableCell>
              <TableCell className="font-mono text-xs">{c.ip ?? '—'}</TableCell>
              <TableCell className="whitespace-nowrap text-sm">
                {[c.city, c.country && countryLabel(c.country)].filter(Boolean).join(', ') || '—'}
              </TableCell>
              <TableCell className="max-w-[140px] truncate text-sm">{referrerLabel(c.referrer)}</TableCell>
              <TableCell>
                <div className="flex items-center gap-1.5 whitespace-nowrap text-sm">
                  {c.isBot ? (
                    <Bot className="size-3.5 text-amber-500" />
                  ) : (
                    <User className="size-3.5 text-emerald-500" />
                  )}
                  <span>{c.browser ?? 'Unknown'}</span>
                  {c.isBot && (
                    <Badge variant="secondary" className="text-[11px] font-normal">
                      bot
                    </Badge>
                  )}
                </div>
                <div className="text-xs text-muted-foreground">{[c.os, c.deviceType].filter(Boolean).join(' · ')}</div>
              </TableCell>
              <TableCell
                className="hidden max-w-[220px] truncate font-mono text-xs text-muted-foreground lg:table-cell"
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
