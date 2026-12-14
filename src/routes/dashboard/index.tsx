import { useDecision } from '~/components/confirm-dialog'
import { Popover, PopoverTrigger, PopoverContent } from '~/components/ui/popover'
import { Empty, EmptyHeader, EmptyTitle, EmptyDescription, EmptyMedia } from '~/components/ui/empty'
import { Link2 } from 'lucide-react'
import { DropdownMenuGroup } from '~/components/ui/dropdown-menu'
import { dependencies } from '~/components/link-impact'
import { DeleteLinksDialog } from '~/components/delete-links-dialog'
import { LinkCommands } from '~/components/link-commands'
import { FloatingNewLink, QuickLink } from '~/components/quick-link'
import { CopyLink, InlineTitle, ShareLink, SiteIcon, Sparkline, copyLink, useShortBase } from '~/components/link-tools'
import {
  Dialog,
  DialogClose,
  DialogTrigger,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '~/components/ui/dialog'
import { History, ChevronRight, Pause, Play, Tags } from 'lucide-react'
import { Link, createFileRoute, useRouter, useRouteContext } from '@tanstack/react-router'
import { useEffect, useMemo, useState, useRef, useImperativeHandle, type Ref, type ReactNode } from 'react'
import { toast } from 'sonner'
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  BarChart3,
  Check,
  Copy,
  CopyPlus,
  Download,
  EyeOff,
  Info,
  Lock,
  MoreHorizontal,
  Pencil,
  Plus,
  QrCode,
  Search,
  SearchX,
  SlidersHorizontal,
  TimerOff,
  Trash2,
  Upload,
  X,
} from 'lucide-react'
import { bulkDeleteLinks, bulkExpireLinks, deleteLink, editLinkField, getOverview, listLinks } from '~/lib/links'
import { listUserDirectory } from '~/lib/users'
import type { SafeLink as LinkRow } from '~/lib/links'
import { csvCell } from '~/lib/csv'
import { cn } from '~/lib/utils'
import { Button } from '~/components/ui/button'
import { Input } from '~/components/ui/input'
import { Checkbox } from '~/components/ui/checkbox'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '~/components/ui/table'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '~/components/ui/dropdown-menu'
import { Select } from '~/components/ui/select'
import { PageHeader, Stat, StatGrid } from '~/components/page-header'
import { InputGroup, InputGroupAddon, InputGroupInput } from '~/components/ui/input-group'
import { Kbd } from '~/components/ui/kbd'
import { Badge } from '~/components/ui/badge'
import { LinkEditorSheet } from '~/components/link-form'
import { LinkQrDialog } from '~/components/link-qr-dialog'
import { LinkImportDialog } from '~/components/link-import-dialog'
import { BulkEditLinksDialog } from '~/components/bulk-edit-links-dialog'
import { LinkDetailsSheet, type LinkOwner } from '~/components/link-details'
import { ClickUsage, StateNote, StatusBadge, displayUrl, linkState, type LinkState } from '~/components/link-status'
import { LocalTime } from '~/components/local-time'

export const Route = createFileRoute('/dashboard/')({
  validateSearch: (search: Record<string, unknown>): { scope?: string } =>
    search.scope === 'instance' ? { scope: 'instance' } : {},
  loaderDeps: ({ search }) => ({ scope: search.scope }),
  loader: async ({ deps, context }) => {
    const instance = context.user.role === 'admin' && deps.scope === 'instance'
    const [links, overview, users] = await Promise.all([
      listLinks({ data: { instance } }),
      getOverview({ data: { instance } }),
      instance ? listUserDirectory() : [],
    ])
    return { links, overview, users, instance }
  },
  component: LinksPage,
})

type SortKey = 'code' | 'url' | 'clickCount' | 'createdAt' | 'expiresAt'
type StatusFilter = 'all' | LinkState | 'protected' | 'unused'

const STATUS_FILTERS: { value: StatusFilter; label: string; matches: (link: LinkRow) => boolean }[] = [
  { value: 'all', label: 'All', matches: () => true },
  { value: 'active', label: 'Active', matches: (l) => linkState(l) === 'active' },
  { value: 'scheduled', label: 'Scheduled', matches: (l) => linkState(l) === 'scheduled' },
  { value: 'paused', label: 'Paused', matches: (l) => linkState(l) === 'paused' },
  { value: 'expired', label: 'Expired', matches: (l) => linkState(l) === 'expired' },
  { value: 'limit-reached', label: 'Limit reached', matches: (l) => linkState(l) === 'limit-reached' },
  { value: 'protected', label: 'Password', matches: (l) => l.passwordProtected },
  { value: 'unused', label: 'No clicks', matches: (l) => l.clickCount === 0 },
]

const SORT_OPTIONS: { value: SortKey; label: string; asc: boolean }[] = [
  { value: 'createdAt', label: 'Newest', asc: false },
  { value: 'clickCount', label: 'Most clicks', asc: false },
  { value: 'code', label: 'Short link (A–Z)', asc: true },
  { value: 'url', label: 'Destination (A–Z)', asc: true },
  { value: 'expiresAt', label: 'Expiring soonest', asc: true },
]

const UNTAGGED = '__untagged__'

const plural = (n: number, word: string) => `${n.toLocaleString('en-US')} ${word}${n === 1 ? '' : 's'}`

/** What a row can do; `undefined` handlers are hidden from read-only viewers. */
interface RowActions {
  /** Opens the link: the editor for editors, the read-only details panel for guests. */
  open: (link: LinkRow) => void
  qr: (link: LinkRow) => void
  copy: (link: LinkRow) => void
  trends: Record<string, number[]>
  refresh?: () => void
  togglePause?: (link: LinkRow) => void
  filterByTag: (tag: string) => void
  edit?: (link: LinkRow) => void
  duplicate?: (link: LinkRow) => void
  remove?: (link: LinkRow) => void
}

type EditorHandle = {
  open: (link: LinkRow | null, duplicate?: boolean) => void
  close: () => void
}

// Keep opening and closing the editor independent of the number of rows on screen.
function DashboardEditor({
  ref,
  draft,
  ownerOf,
  onSaved,
  onShowQr,
  onDelete,
}: {
  ref: Ref<EditorHandle>
  draft: string
  ownerOf?: (link: LinkRow) => LinkOwner | undefined
  onSaved: (link: LinkRow, created: boolean) => void
  onShowQr: (link: LinkRow) => void
  onDelete: (link: LinkRow) => void
}) {
  const [state, setState] = useState<{ open: boolean; link: LinkRow | null; duplicate: boolean }>({
    open: false,
    link: null,
    duplicate: false,
  })
  useImperativeHandle(
    ref,
    () => ({
      open: (link, duplicate = false) => setState({ open: true, link, duplicate }),
      close: () => setState((prev) => ({ ...prev, open: false })),
    }),
    [],
  )
  return (
    <LinkEditorSheet
      {...state}
      onOpenChange={(open) => setState((prev) => ({ ...prev, open }))}
      owner={state.link ? ownerOf?.(state.link) : undefined}
      initialUrl={state.link ? '' : draft}
      onSaved={(link) => onSaved(link, !state.link || state.duplicate)}
      onShowQr={onShowQr}
      onDelete={onDelete}
    />
  )
}

// Hydration initially renders both layouts. Keep that first batch small on phones.
const INITIAL_ROWS = 12
const ROW_BATCH = 50

function LinksPage() {
  const { decide } = useDecision()
  const router = useRouter()
  const base = useShortBase()
  const shortUrl = (code: string) => `${base}/${code}`
  const { user } = useRouteContext({ from: '/dashboard' })
  const readOnly = user?.role === 'guest'
  const { links, overview, users, instance } = Route.useLoaderData()
  const ownerById = useMemo(() => new Map(users.map((u) => [u.id, u])), [users])
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState<StatusFilter>('all')
  const [activeTags, setActiveTags] = useState<Set<string>>(new Set())
  const [sortKey, setSortKey] = useState<SortKey>('createdAt')
  const [sortAsc, setSortAsc] = useState(false)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const editor = useRef<EditorHandle>(null)
  const [qrFor, setQrFor] = useState<string | null>(null)
  const [detailsId, setDetailsId] = useState<string | null>(null)
  const [importOpen, setImportOpen] = useState(false)
  const [bulkEditOpen, setBulkEditOpen] = useState(false)

  const [mobile, setMobile] = useState<boolean | null>(null)
  useEffect(() => {
    const media = window.matchMedia('(width < 48rem)')
    const sync = () => setMobile(media.matches)
    sync()
    media.addEventListener('change', sync)
    return () => media.removeEventListener('change', sync)
  }, [])
  const [deleting, setDeleting] = useState<LinkRow | 'bulk' | null>(null)
  const [draft, setDraft] = useState('')
  useEffect(() => {
    navigator.serviceWorker?.register('/sw.js').catch(() => {})
    const value = new URLSearchParams(location.hash.slice(1)).get('save')
    if (value && /^https?:\/\//i.test(value)) {
      setDraft(value)
      history.replaceState(history.state, '', location.pathname + location.search)
    }
  }, [])
  const [created, setCreated] = useState<LinkRow>()
  const latest = created && (links.find((link) => link.id === created.id) ?? created)
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [tagSearch, setTagSearch] = useState('')
  const [limit, setLimit] = useState(INITIAL_ROWS)
  const allTags = useMemo(() => [...new Set(links.flatMap((l) => l.tags))].sort(), [links])

  const ownerOf = (link: LinkRow): LinkOwner | undefined => (link.userId ? ownerById.get(link.userId) : undefined)

  // Search and tags narrow the set the status tabs count over; the status tab then narrows it further.
  const matching = useMemo(() => {
    const q = query.trim().toLowerCase()
    return links.filter((l) => {
      if (q) {
        const owner = l.userId ? ownerById.get(l.userId) : null
        const haystack = [l.code, l.url, l.title ?? '', ...l.tags, ...(owner ? [owner.email, owner.name] : [])]
          .join('\n')
          .toLowerCase()
        if (!haystack.includes(q)) return false
      }
      if (activeTags.size > 0) {
        return [...activeTags].some((t) => (t === UNTAGGED ? l.tags.length === 0 : l.tags.includes(t)))
      }
      return true
    })
  }, [links, query, activeTags, ownerById])

  const statusCounts = useMemo(
    () =>
      Object.fromEntries(STATUS_FILTERS.map((f) => [f.value, matching.filter(f.matches).length])) as Record<
        StatusFilter,
        number
      >,
    [matching],
  )

  const filtered = useMemo(() => {
    const matches = STATUS_FILTERS.find((f) => f.value === status)!.matches
    const dir = sortAsc ? 1 : -1
    return matching.filter(matches).sort((a, b) => {
      const av = a[sortKey]
      const bv = b[sortKey]
      if (av == null && bv == null) return 0
      if (av == null) return 1 // nulls last regardless of direction
      if (bv == null) return -1
      if (typeof av === 'number' && typeof bv === 'number') return (av - bv) * dir
      if (av instanceof Date && bv instanceof Date) return (av.getTime() - bv.getTime()) * dir
      return String(av).localeCompare(String(bv)) * dir
    })
  }, [matching, status, sortKey, sortAsc])

  const filtersActive = query !== '' || status !== 'all' || activeTags.size > 0
  const activeCount = links.filter((l) => linkState(l) === 'active').length
  const detailsLink = detailsId ? (links.find((l) => l.id === detailsId) ?? null) : null

  function clearFilters() {
    setQuery('')
    setStatus('all')
    setActiveTags(new Set())
  }

  function toggleTag(tag: string) {
    const next = new Set(activeTags)
    if (next.has(tag)) next.delete(tag)
    else next.add(tag)
    setActiveTags(next)
  }

  const refresh = () => {
    setSelected(new Set())
    router.invalidate()
  }

  const visible = filtered.slice(0, limit)
  const allVisibleSelected = visible.length > 0 && visible.every((l) => selected.has(l.id))

  function toggleAll() {
    if (allVisibleSelected) {
      setSelected(new Set())
    } else {
      if (visible.length > 100) return toast.error('Filter the list to select up to 100 links.')
      setSelected(new Set(visible.map((l) => l.id)))
    }
  }

  function toggleOne(id: string) {
    const next = new Set(selected)
    if (next.has(id)) next.delete(id)
    else if (next.size === 100) return toast.error('Select up to 100 links at a time.')
    else next.add(id)
    setSelected(next)
  }

  function toggleSort(key: SortKey) {
    if (sortKey === key) {
      setSortAsc(!sortAsc)
    } else {
      setSortKey(key)
      setSortAsc(SORT_OPTIONS.find((o) => o.value === key)!.asc)
    }
  }

  function openEditor(link: LinkRow | null, duplicate = false) {
    editor.current?.open(link, duplicate)
  }

  async function onDelete(link: LinkRow) {
    await deleteLink({ data: { id: link.id } })
    toast.success('Link deleted')
    editor.current?.close()
    if (link.id === created?.id) setCreated(undefined)
    refresh()
  }

  async function changeStatus(link: LinkRow, status: 'active' | 'paused', undo = false) {
    try {
      if (status === 'paused' && !undo) {
        const refs = await dependencies([link.id]).catch(() => 'Coverage unavailable')
        if (refs && !(await decide('Pause link', true, 'Pause this link? Review dependencies first.\n' + refs))) return
      }
      await editLinkField({ data: { id: link.id, status } })
      refresh()
      toast.success(status === 'paused' ? 'Link paused' : 'Link resumed', {
        action: undo
          ? undefined
          : {
              label: 'Undo',
              onClick: () => void changeStatus(link, link.status === 'paused' ? 'paused' : 'active', true),
            },
      })
    } catch (error) {
      toast.error((error as Error).message)
    }
  }

  const actions: RowActions = {
    open: readOnly ? (link) => setDetailsId(link.id) : (link) => openEditor(link),
    qr: (link) => setQrFor(link.code),
    copy: (link) => void copyLink(shortUrl(link.code)),
    trends: overview.trends,
    filterByTag: toggleTag,
    ...(!readOnly && {
      refresh,
      togglePause: (link: LinkRow) => void changeStatus(link, link.status === 'paused' ? 'active' : 'paused'),
      edit: (link: LinkRow) => openEditor(link),
      duplicate: (link: LinkRow) => openEditor(link, true),
      remove: (link: LinkRow) => setDeleting(link),
    }),
  }

  async function onBulkDelete() {
    const { count } = await bulkDeleteLinks({ data: { ids: [...selected] } })
    if (created && selected.has(created.id)) setCreated(undefined)
    toast.success(`${plural(count, 'link')} deleted`)
    refresh()
  }

  async function onBulkExpire() {
    const { count } = await bulkExpireLinks({ data: { ids: [...selected] } })
    toast.success(`${plural(count, 'link')} expired`)
    refresh()
  }

  function onBulkExport() {
    const rows = links.filter((l) => selected.has(l.id))
    const csv = [
      'code,short_url,destination,title,tags,status,starts_at,expires_at,expired_redirect_url,max_clicks,privacy_enabled,clicks,created_at,password_protected',
      ...rows.map((l) =>
        [
          csvCell(l.code),
          csvCell(shortUrl(l.code)),
          csvCell(l.url),
          csvCell(l.title),
          csvCell(l.tags.join(' ')),
          csvCell(l.status),
          csvCell(l.startsAt ? new Date(l.startsAt).toISOString() : null),
          csvCell(l.expiresAt ? new Date(l.expiresAt).toISOString() : null),
          csvCell(l.expiredRedirectUrl),
          csvCell(l.maxClicks),
          l.privacyEnabled ? 'yes' : 'no',
          l.clickCount,
          csvCell(l.createdAt ? new Date(l.createdAt).toISOString() : null),
          l.passwordProtected ? 'yes' : 'no',
        ].join(','),
      ),
    ].join('\n')
    const blob = new Blob([csv], { type: 'text/csv' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `linkify-export-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(a.href)
    toast.success(`Exported ${plural(rows.length, 'link')}`)
  }

  const statusPicker = (
    <Select aria-label="Filter by status" value={status} onChange={(e) => setStatus(e.target.value as StatusFilter)}>
      {STATUS_FILTERS.map((f) => (
        <option key={f.value} value={f.value}>
          {f.value === 'all' ? 'All statuses' : f.label} ({statusCounts[f.value]})
        </option>
      ))}
    </Select>
  )
  const tags = [...allTags, UNTAGGED].filter((t) =>
    (t === UNTAGGED ? 'Untagged' : t).toLowerCase().includes(tagSearch.toLowerCase()),
  )
  const tagPicker = (
    <>
      <Input
        placeholder="Search tags"
        aria-label="Search tags"
        value={tagSearch}
        onChange={(e) => setTagSearch(e.target.value)}
      />
      <div className="flex max-h-56 flex-wrap gap-2 overflow-auto">
        {tags.map((t) => (
          <TagChip key={t} active={activeTags.has(t)} onClick={() => toggleTag(t)}>
            {t === UNTAGGED ? 'Untagged' : t}
          </TagChip>
        ))}
        {!tags.length && <p className="text-sm">No matching tags.</p>}
      </div>
    </>
  )
  return (
    <div
      className={cn(
        'grid grid-cols-1 gap-5',
        (selected.size > 0 || !readOnly) && 'pb-24 md:pb-0',
        selected.size > 0 && 'md:pb-24',
      )}
    >
      {instance && (
        <a
          href="/dashboard/users"
          className="inline-flex w-fit items-center gap-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
        >
          ← Instance administration
        </a>
      )}
      <PageHeader
        title={instance ? 'All personal links' : readOnly ? 'Shared links' : 'Links'}
        description={
          links.length > 0
            ? `${activeCount} of ${plural(links.length, 'link')} active`
            : readOnly
              ? 'Read-only access to shared short links.'
              : 'Shorten, organize, and track your links.'
        }
        className="flex-row items-center justify-between sm:items-center"
        actions={
          <>
            <LinkCommands
              links={links}
              onNew={readOnly ? undefined : () => openEditor(null)}
              onOpen={actions.open}
              onImport={() => setImportOpen(true)}
            />
            {!readOnly && (
              <>
                <Button variant="outline" size="sm" className="h-9" onClick={() => setImportOpen(true)}>
                  <Upload data-icon="inline-start" /> Import
                </Button>
                <Button size="sm" className="hidden h-9 sm:inline-flex" onClick={() => openEditor(null)}>
                  <Plus data-icon="inline-start" /> New link
                </Button>
              </>
            )}
          </>
        }
      />
      {!readOnly && (
        <div className="relative">
          <QuickLink
            url={draft}
            setUrl={setDraft}
            result={latest}
            setResult={setCreated}
            onOptions={() => openEditor(null)}
            onQr={setQrFor}
            refresh={refresh}
          />
          {!selected.size && <FloatingNewLink onNew={() => openEditor(null)} />}
        </div>
      )}
      {links.length > 0 && (
        <StatGrid label="Last 30 days overview">
          <Stat
            label="Active links"
            value={activeCount}
            hint={`of ${plural(links.length, 'total link')}`}
          />
          <Stat
            label="Clicks (30d)"
            value={overview.clicks30d}
            hint={overview.clicks30d === 0 ? 'No clicks yet' : 'Last 30 days'}
          >
            <Sparkline values={overview.daily} className="hidden w-20 sm:block" />
          </Stat>
          <Stat
            label="Unique visitors"
            value={overview.unique30d}
            hint="Last 30 days"
          />
          <Stat
            label="Bot clicks"
            value={overview.bots30d}
            hint="Filtered automatically"
          />
        </StatGrid>
      )}
      <section aria-label="Links" className="flex flex-col gap-3">
        <div className={cn('flex items-center gap-2', links.length === 0 && 'hidden')}>
          <InputGroup className="min-w-0 flex-1 bg-card md:max-w-sm md:mr-auto">
            <InputGroupAddon>
              <Search aria-hidden />
            </InputGroupAddon>
            <InputGroupInput
              id="link-search"
              type="search"
              placeholder="Search links, destinations, or tags…"
              aria-label="Search links"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            {!query && (
              <InputGroupAddon align="inline-end" className="hidden sm:flex">
                <Kbd>/</Kbd>
              </InputGroupAddon>
            )}
          </InputGroup>
          <div className="hidden md:block">{statusPicker}</div>
          <div className="relative hidden md:block">
            <Popover onOpenChange={() => setTagSearch('')}>
              <PopoverTrigger asChild>
                <Button variant="outline">
                  <Tags data-icon="inline-start" />
                  <span>Tags</span>
                  {activeTags.size > 0 && (
                    <Badge variant="secondary" className="ml-0.5 px-1.5 text-[11px]">
                      {activeTags.size}
                    </Badge>
                  )}
                </Button>
              </PopoverTrigger>
              <PopoverContent align="end" className="flex w-80 flex-col gap-3 p-4">
                {tagPicker}
              </PopoverContent>
            </Popover>
          </div>
          <Button
            variant="outline"
            className="bg-card md:hidden"
            onClick={() => {
              setTagSearch('')
              setFiltersOpen(true)
            }}
          >
            <SlidersHorizontal data-icon="inline-start" /> Filters {activeTags.size || ''}
          </Button>
        </div>
        <Dialog open={filtersOpen} onOpenChange={setFiltersOpen}>
          <DialogContent className="bottom-dialog gap-4">
            <DialogTitle>Filter links</DialogTitle>
            <DialogDescription className="sr-only">Select any matching tags.</DialogDescription>
            <div className="grid gap-3 md:hidden">
              {statusPicker}
              <Select aria-label="Sort links" value={sortKey} onChange={(e) => toggleSort(e.target.value as SortKey)}>
                {SORT_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </Select>
            </div>
            {tagPicker}
            <div className="flex justify-between">
              <Button variant="ghost" onClick={clearFilters}>
                Clear filters
              </Button>
              <Button onClick={() => setFiltersOpen(false)}>Show {plural(filtered.length, 'link')}</Button>
            </div>
          </DialogContent>
        </Dialog>
        {activeTags.size > 0 && (
          <div className="flex flex-wrap gap-1">
            {[...activeTags].map((t) => (
              <TagChip key={t} active onClick={() => toggleTag(t)}>
                {t === UNTAGGED ? 'Untagged' : t}
              </TagChip>
            ))}
          </div>
        )}
        <div
          className={cn(
            (!filtersActive || links.length === 0) && 'md:hidden',
            links.length === 0 && 'hidden',
            'flex flex-wrap min-h-8 items-center justify-between gap-3 text-sm text-muted-foreground',
          )}
        >
          <label className="flex items-center gap-2 md:hidden">
            <Checkbox checked={allVisibleSelected} onCheckedChange={toggleAll} disabled={filtered.length === 0} />
            {filtered.length > visible.length ? `Select first ${visible.length}` : 'Select all'}
          </label>
          <span className="tabular-nums" aria-live="polite">
            {filtered.length === links.length
              ? `${activeCount} of ${links.length} active`
              : `${filtered.length.toLocaleString('en-US')} of ${plural(links.length, 'link')}`}
          </span>
          {filtersActive && (
            <Button variant="ghost" size="sm" className="ml-auto h-7 text-muted-foreground" onClick={clearFilters}>
              <X /> Clear filters
            </Button>
          )}
        </div>

        <div className="overflow-hidden rounded-xl border bg-card shadow-2xs">
          {filtered.length === 0 ? (
            <EmptyState
              filtered={links.length > 0}
              readOnly={readOnly}
              onClear={clearFilters}
              onCreate={() => openEditor(null)}
            />
          ) : (
            <>
              {mobile !== true && (
                <LinksTable
                  links={visible}
                  selected={selected}
                  allSelected={allVisibleSelected}
                  onToggleAll={toggleAll}
                  onToggle={toggleOne}
                  sortKey={sortKey}
                  sortAsc={sortAsc}
                  onSort={toggleSort}
                  ownerOf={instance ? ownerOf : undefined}
                  actions={actions}
                />
              )}
              {mobile !== false && (
                <ul className="divide-y md:hidden">
                  {visible.map((link) => (
                    <LinkCard
                      key={link.id}
                      link={link}
                      selected={selected.has(link.id)}
                      onToggle={() => toggleOne(link.id)}
                      actions={actions}
                      owner={instance ? ownerOf(link)?.name : undefined}
                    />
                  ))}
                </ul>
              )}
            </>
          )}
        </div>
        {limit < filtered.length && (
          <Button variant="outline" onClick={() => setLimit(limit < ROW_BATCH ? ROW_BATCH : limit + ROW_BATCH)}>
            Show more links · {visible.length} of {filtered.length}
          </Button>
        )}
      </section>

      {selected.size > 0 && (
        <BulkBar
          count={selected.size}
          readOnly={readOnly}
          onExport={onBulkExport}
          onExpire={onBulkExpire}
          onEdit={() => setBulkEditOpen(true)}
          onDelete={() => setDeleting('bulk')}
          onClear={() => setSelected(new Set())}
        />
      )}

      {readOnly ? (
        <LinkDetailsSheet
          link={detailsLink}
          ownerOf={ownerOf}
          onClose={() => setDetailsId(null)}
          onShowQr={actions.qr}
        />
      ) : (
        <DashboardEditor
          ref={editor}
          ownerOf={instance ? ownerOf : undefined}
          draft={draft}
          onSaved={(saved, isNew) => {
            if (isNew) {
              setCreated(saved)
              setDraft('')
              window.scrollTo({ top: 0 })
            } else if (created?.id === saved.id) setCreated(saved)
            refresh()
          }}
          onShowQr={actions.qr}
          onDelete={setDeleting}
        />
      )}
      <LinkImportDialog open={importOpen} onOpenChange={setImportOpen} onImported={refresh} />
      <BulkEditLinksDialog
        open={bulkEditOpen}
        onOpenChange={setBulkEditOpen}
        ids={[...selected]}
        users={users}
        isAdmin={instance}
        onSaved={refresh}
      />
      {!readOnly && deleting && (
        <DeleteLinksDialog
          ids={deleting === 'bulk' ? [...selected] : [deleting.id]}
          target={deleting === 'bulk' ? plural(selected.size, 'link') : `/${deleting.code}`}
          count={deleting === 'bulk' ? selected.size : 1}
          onClose={() => setDeleting(null)}
          onDelete={deleting === 'bulk' ? onBulkDelete : () => onDelete(deleting)}
        />
      )}
      <LinkQrDialog code={qrFor} onClose={() => setQrFor(null)} />
    </div>
  )
}

function TagChip({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <Button
      variant="outline"
      size="content"
      type="button"
      aria-pressed={active}
      onClick={onClick}
      title={active ? 'Remove tag filter' : 'Filter by this tag'}
      className={cn(
        'inline-flex h-9 cursor-pointer items-center gap-1 rounded-full border px-2.5 text-xs font-medium transition-colors',
        'focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring',
        active
          ? 'border-primary bg-accent text-primary'
          : 'border-border bg-background text-muted-foreground hover:border-foreground/30 hover:text-foreground',
      )}
    >
      {active && <Check className="size-3" />}
      {children}
    </Button>
  )
}

function LinksTable({
  links,
  selected,
  allSelected,
  onToggleAll,
  onToggle,
  sortKey,
  sortAsc,
  onSort,
  ownerOf,
  actions,
}: {
  links: LinkRow[]
  selected: Set<string>
  allSelected: boolean
  onToggleAll: () => void
  onToggle: (id: string) => void
  sortKey: SortKey
  sortAsc: boolean
  onSort: (key: SortKey) => void
  /** Only admins see an owner column. */
  ownerOf?: (link: LinkRow) => LinkOwner | undefined
  actions: RowActions
}) {
  const sortProps = { currentKey: sortKey, asc: sortAsc, onSort }
  const showStatus = links.some((link) => linkState(link) !== 'active' || link.privacyEnabled || link.expiresAt)
  const hasTrend = links.some((link) => actions.trends[link.id]?.some(Boolean))
  return (
    <div className="hidden md:block">
      <Table>
        <TableHeader className="bg-muted/40">
          <TableRow className="hover:bg-transparent">
            <TableHead className="w-10 pl-4">
              <Checkbox
                checked={allSelected}
                onCheckedChange={onToggleAll}
                aria-label="Select all"
                title={`Select all ${links.length} displayed links`}
              />
            </TableHead>
            <SortableHead label="Link" sortKeyName="code" {...sortProps} />
            {showStatus && <TableHead>Status</TableHead>}
            {hasTrend && (
              <TableHead
                className="hidden whitespace-nowrap lg:table-cell"
                title="Daily clicks scaled to each link’s peak"
              >
                30d trend
              </TableHead>
            )}
            <SortableHead
              label="All-time clicks"
              sortKeyName="clickCount"
              className="whitespace-nowrap text-right"
              {...sortProps}
            />
            <SortableHead
              label="Created"
              sortKeyName="createdAt"
              className="hidden pl-8 lg:table-cell"
              {...sortProps}
            />
            {ownerOf && <TableHead className="hidden xl:table-cell">Owner</TableHead>}
            <TableHead className="w-24 pr-4">
              <span className="sr-only">Actions</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {links.map((link) => {
            const state = linkState(link)
            const owner = ownerOf?.(link)
            return (
              <TableRow key={link.id} data-state={selected.has(link.id) ? 'selected' : undefined} className="group">
                <TableCell className="pl-4">
                  <Checkbox
                    checked={selected.has(link.id)}
                    onCheckedChange={() => onToggle(link.id)}
                    aria-label={`Select /${link.code}`}
                  />
                </TableCell>
                {/* w-full + max-w-0 lets the identity column absorb spare width and truncate long URLs. */}
                <TableCell className="w-full max-w-0 py-3">
                  <LinkIdentity link={link} actions={actions} owner={owner?.name} />
                </TableCell>
                {showStatus && (
                  <TableCell>
                    <div className="grid justify-items-start gap-1">
                      <StatusBadge state={state} plain />
                      {link.privacyEnabled && (
                        <span
                          className="flex items-center gap-1 whitespace-nowrap text-xs text-muted-foreground"
                          title="IP, city and user agent are not stored"
                        >
                          <EyeOff className="size-3.5" /> Privacy mode
                        </span>
                      )}
                      <StateNote link={link} state={state} />
                    </div>
                  </TableCell>
                )}
                {hasTrend && (
                  <TableCell
                    className="hidden lg:table-cell"
                    title={
                      plural(
                        (actions.trends[link.id] ?? []).reduce((a, b) => a + b, 0),
                        'click',
                      ) + ' in the last 30 days'
                    }
                  >
                    <Sparkline showEmpty values={actions.trends[link.id]} className="w-20" />
                  </TableCell>
                )}
                <TableCell className="text-right">
                  <Link
                    to="/dashboard/links/$code"
                    params={{ code: link.code }}
                    title="All-time clicks and last 30 days of activity"
                    className="flex items-center justify-end gap-2 hover:text-primary"
                  >
                    <ClickUsage count={link.clickCount} max={link.maxClicks} className="min-w-12" />
                  </Link>
                </TableCell>
                <TableCell className="hidden whitespace-nowrap pl-8 text-muted-foreground lg:table-cell">
                  <LocalTime value={link.createdAt} dateOnly />
                </TableCell>
                {ownerOf && (
                  <TableCell className="hidden max-w-48 xl:table-cell">
                    <div className="truncate" title={owner?.email}>
                      {owner?.name ?? '—'}
                    </div>
                    {owner && (
                      <div className="truncate text-xs text-muted-foreground">
                        {owner.deactivatedAt ? 'Deactivated' : owner.email}
                      </div>
                    )}
                  </TableCell>
                )}
                <TableCell className="pr-4">
                  <div className="flex items-center justify-end gap-0.5">
                    <CopyLink compact code={link.code} />
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-10 max-lg:hidden"
                      title="QR code"
                      aria-label={`QR code for /${link.code}`}
                      onClick={() => actions.qr(link)}
                    >
                      <QrCode />
                    </Button>
                    <RowMenu link={link} actions={actions} />
                  </div>
                </TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
    </div>
  )
}

/** Short link, title, destination, flags, and tags — the parts that identify a link at a glance. */
function LinkIdentity({ link, actions, owner }: { link: LinkRow; actions: RowActions; owner?: string }) {
  return (
    <div className="flex min-w-0 items-start gap-3">
      <div className="hidden pt-1 md:block">
        <SiteIcon url={link.url} />
      </div>
      <div className="grid min-w-0 flex-1 grid-cols-1 max-md:gap-0.5">
        <div className="flex min-w-0 flex-col items-start gap-x-2 md:min-h-7 md:flex-row md:items-center">
          <div className="flex min-w-0 max-w-full items-center gap-1 max-md:w-full max-md:pr-10 md:shrink-0 md:max-w-[52%]">
            <span className="shrink-0 md:hidden">
              <SiteIcon small url={link.url} />
            </span>
            <Button
              variant="link"
              size="content"
              type="button"
              onClick={() => actions.open(link)}
              className="block min-w-0 max-w-full cursor-pointer truncate whitespace-nowrap text-left rounded-sm text-primary font-mono text-sm font-medium hover:underline focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              aria-label={`/${link.code}`}
              title={`/${link.code} · ${actions.edit ? 'Open and edit this link' : 'View link details'}`}
            >
              {link.code.length > 22 ? (
                <span className="flex min-w-0" aria-hidden>
                  <span className="truncate">/{link.code.slice(0, -6)}</span>
                  <span className="shrink-0">{link.code.slice(-6)}</span>
                </span>
              ) : (
                <span className="block truncate">/{link.code}</span>
              )}
            </Button>
            {link.passwordProtected && (
              <span title="Password protected" className="shrink-0 text-muted-foreground">
                <Lock className="size-3.5" />
                <span className="sr-only">Password protected</span>
              </span>
            )}
            <div className="ml-auto shrink-0 md:hidden">
              <CopyLink compact code={link.code} />
            </div>
          </div>
          {(link.title ?? '').trim().toLowerCase() !== link.code.toLowerCase() && (
            <InlineTitle link={link} refresh={actions.refresh} />
          )}
        </div>
        <div className="flex min-w-0 items-center gap-2 md:max-lg:gap-1">
          <a
            href={link.url}
            target="_blank"
            rel="noreferrer"
            title={link.url}
            className="flex min-w-0 items-center gap-1 text-sm text-muted-foreground hover:text-foreground hover:underline"
          >
            <svg
              aria-hidden
              className="hidden size-4 shrink-0 text-primary/65 md:block"
              viewBox="0 0 16 16"
              stroke="currentColor"
              fill="none"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M2 2h5a2 2 0 0 1 0 4H5a2.5 2.5 0 0 0 0 5h9m-3-3 3 3-3 3" />
            </svg>

            <span className="truncate">{displayUrl(link.url)}</span>
          </a>
          {link.tags.length > 0 && (
            <div className="hidden shrink-0 flex-wrap gap-1 md:flex md:max-lg:max-w-[28%] lg:max-w-[48%]">
              {link.tags.map((t) => (
                <Button
                  variant="secondary"
                  size="content"
                  key={t}
                  type="button"
                  onClick={() => actions.filterByTag(t)}
                  title={`Filter by ${t}`}
                  className="block max-w-full cursor-pointer truncate whitespace-nowrap rounded-full bg-secondary px-1.5 py-0.5 text-[11px] font-medium text-secondary-foreground transition-colors hover:bg-secondary/70 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                >
                  {t}
                </Button>
              ))}
            </div>
          )}
        </div>
        {owner && <span className="truncate text-[13px] text-muted-foreground xl:hidden">by {owner}</span>}
      </div>
    </div>
  )
}

function LinkCard({
  link,
  selected,
  onToggle,
  actions,
  owner,
}: {
  link: LinkRow
  selected: boolean
  onToggle: () => void
  actions: RowActions
  owner?: string
}) {
  const state = linkState(link)
  return (
    <li
      className={cn(
        'group flex gap-3 px-4 py-2 transition-colors [content-visibility:auto] [contain-intrinsic-size:auto_150px]',
        selected && 'bg-muted/60',
      )}
    >
      <Checkbox className="mt-1.5" checked={selected} onCheckedChange={onToggle} aria-label={`Select /${link.code}`} />
      <div className="grid min-w-0 flex-1 grid-cols-1 gap-1">
        <div className="relative">
          <div className="min-w-0 flex-1">
            <LinkIdentity link={link} actions={actions} owner={owner} />
          </div>
          <div className="absolute top-0 right-0">
            <RowMenu mobile link={link} actions={actions} />
          </div>
        </div>
        {(link.privacyEnabled || link.tags.length > 0) && (
          <div className="flex flex-wrap gap-1">
            {link.privacyEnabled && (
              <span
                className="inline-flex items-center gap-1 text-xs text-muted-foreground"
                title="IP, city and user agent are not stored"
              >
                <EyeOff className="size-3.5" /> Privacy mode
              </span>
            )}
            {link.tags.slice(0, 3).map((tag) => (
              <Button
                variant="secondary"
                size="content"
                key={tag}
                type="button"
                className="block max-w-full truncate whitespace-nowrap rounded-full bg-secondary px-1.5 py-0.5 text-xs text-secondary-foreground"
                onClick={() => actions.filterByTag(tag)}
              >
                {tag}
              </Button>
            ))}
          </div>
        )}
        <details className="group/details">
          <summary className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 py-2 text-sm text-muted-foreground">
            <span className="flex min-w-0 flex-wrap items-center gap-x-2">
              <StatusBadge state={state} plain />
              <StateNote link={link} state={state} />
            </span>
            <span className="flex items-center gap-2">
              <Link
                to="/dashboard/links/$code"
                params={{ code: link.code }}
                className="ml-auto flex items-center gap-1 text-[13px] text-foreground hover:text-primary"
              >
                <BarChart3 className="size-4" />
                <ClickUsage count={link.clickCount} max={link.maxClicks} />
                <span className="hidden min-[380px]:inline">total</span> {link.clickCount === 1 ? 'click' : 'clicks'}
              </Link>
              <ChevronRight className="size-4 group-open/details:rotate-90" />
            </span>
            <span className="sr-only">Details</span>
          </summary>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
            <LocalTime value={link.createdAt} dateOnly />
            {link.tags.slice(3).map((tag) => (
              <TagChip key={tag} active={false} onClick={() => actions.filterByTag(tag)}>
                {tag}
              </TagChip>
            ))}
            <ShareLink code={link.code} />
          </div>
        </details>
      </div>
    </li>
  )
}

function RowMenu({ link, actions, mobile = false }: { link: LinkRow; actions: RowActions; mobile?: boolean }) {
  const paused = link.status === 'paused'
  const items = [
    {
      label: actions.edit ? 'Edit link' : 'View details',
      icon: actions.edit ? Pencil : Info,
      run: actions.edit ?? actions.open,
    },
    {
      label: 'History and monitoring',
      icon: History,
      run: actions.edit
        ? () => window.location.assign('/dashboard/workspaces?org=&id=' + encodeURIComponent(link.id))
        : undefined,
    },
    { label: 'Copy short link', icon: Copy, run: actions.copy },
    { label: 'QR code', icon: QrCode, run: actions.qr },
    { label: paused ? 'Resume link' : 'Pause link', icon: paused ? Play : Pause, run: actions.togglePause },
    { label: 'Duplicate', icon: CopyPlus, run: actions.duplicate },
    { label: 'Delete', icon: Trash2, run: actions.remove, destructive: true },
  ]
  const trigger = (
    <Button
      variant="ghost"
      size="icon-sm"
      className="size-9 shrink-0 text-muted-foreground hover:text-foreground"
      aria-label={`Actions for /${link.code}`}
    >
      <MoreHorizontal />
    </Button>
  )
  const analytics = (
    <Link to="/dashboard/links/$code" params={{ code: link.code }}>
      <BarChart3 /> Analytics
    </Link>
  )

  if (mobile)
    return (
      <Dialog>
        <DialogTrigger asChild>{trigger}</DialogTrigger>
        <DialogContent className="bottom-dialog max-h-[90dvh] gap-1 overflow-y-auto">
          <DialogTitle className="truncate pr-8 pb-3 font-mono">/{link.code}</DialogTitle>
          <DialogDescription className="sr-only">Choose a link action</DialogDescription>
          <DialogClose asChild>
            <Button asChild variant="ghost" className="h-11 justify-start">
              {analytics}
            </Button>
          </DialogClose>
          {items.map(
            ({ label, icon: Icon, run, destructive }) =>
              run && (
                <DialogClose key={label} asChild>
                  <Button
                    variant="ghost"
                    className={`h-11 justify-start ${destructive ? 'text-destructive' : ''}`}
                    onClick={() => run(link)}
                  >
                    <Icon /> {label}
                  </Button>
                </DialogClose>
              ),
          )}
        </DialogContent>
      </Dialog>
    )

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>{trigger}</DropdownMenuTrigger>
      <DropdownMenuContent>
        <DropdownMenuGroup>
          <DropdownMenuItem asChild>{analytics}</DropdownMenuItem>
          {items.map(
            ({ label, icon: Icon, run, destructive }) =>
              run && (
                <DropdownMenuItem
                  key={label}
                  variant={destructive ? 'destructive' : 'default'}
                  onSelect={() => run(link)}
                >
                  <Icon /> {label}
                </DropdownMenuItem>
              ),
          )}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function SortableHead({
  label,
  sortKeyName,
  currentKey,
  asc,
  onSort,
  className = '',
}: {
  label: string
  sortKeyName: SortKey
  currentKey: SortKey
  asc: boolean
  onSort: (key: SortKey) => void
  className?: string
}) {
  const active = currentKey === sortKeyName
  const Icon = !active ? ArrowUpDown : asc ? ArrowUp : ArrowDown
  return (
    <TableHead className={className} aria-sort={active ? (asc ? 'ascending' : 'descending') : undefined}>
      <Button
        variant="ghost"
        size="content"
        type="button"
        onClick={() => onSort(sortKeyName)}
        className={cn(
          'group/sort inline-flex w-full whitespace-nowrap justify-start align-middle cursor-pointer items-center gap-1 rounded-sm hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring',
          className.includes('text-right') && 'flex-row-reverse',
          active && 'text-foreground',
        )}
      >
        {label}
        <Icon
          className={cn(
            'size-3.5',
            !active && 'opacity-40 group-hover/sort:opacity-100 group-focus-visible/sort:opacity-100',
          )}
        />
      </Button>
    </TableHead>
  )
}

function EmptyState({
  filtered,
  readOnly,
  onClear,
  onCreate,
}: {
  filtered: boolean
  readOnly: boolean
  onClear: () => void
  onCreate: () => void
}) {
  return (
    <Empty className="py-16">
      <EmptyHeader>
        <EmptyMedia variant="icon">{filtered ? <SearchX /> : <Link2 />}</EmptyMedia>
        <EmptyTitle>
          {filtered ? 'No links match your filters' : readOnly ? 'Nothing shared yet' : 'Create your first short link'}
        </EmptyTitle>
        <EmptyDescription>
          {filtered
            ? 'Try a different search, status, or tag.'
            : readOnly
              ? 'No links have been shared with this account.'
              : 'Paste a URL above to shorten it, or choose a custom address and set access rules.'}
        </EmptyDescription>
      </EmptyHeader>
      {filtered ? (
        <Button variant="outline" onClick={onClear}>
          Clear filters
        </Button>
      ) : (
        !readOnly && (
          <Button variant="outline" onClick={onCreate}>
            Customize a link
          </Button>
        )
      )}
    </Empty>
  )
}

/** Floating action bar for the current selection. */
function BulkBar({
  count,
  readOnly,
  onExport,
  onExpire,
  onEdit,
  onDelete,
  onClear,
}: {
  count: number
  readOnly: boolean
  onExport: () => void
  onExpire: () => void
  onEdit: () => void
  onDelete: () => void
  onClear: () => void
}) {
  const label = 'hidden sm:inline'
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-4 z-40 flex justify-center px-4 motion-safe:animate-rise-in">
      <div
        role="toolbar"
        aria-label="Bulk actions"
        className="pointer-events-auto flex max-w-full flex-wrap items-center justify-center gap-1 rounded-full border bg-popover/95 px-2.5 py-1.5 text-popover-foreground shadow-xl backdrop-blur-md"
      >
        <span className="px-2 text-sm font-medium tabular-nums">{count} selected</span>
        <span className="mx-1 h-5 w-px bg-border" aria-hidden />
        <Button variant="ghost" size="sm" onClick={onExport} title="Export CSV">
          <Download />
          <span className={label}>Export</span>
        </Button>
        {!readOnly && (
          <>
            <Button variant="ghost" size="sm" onClick={onExpire} title="Expire now">
              <TimerOff />
              <span className={label}>Expire</span>
            </Button>
            <Button variant="ghost" size="sm" onClick={onEdit} title="Edit">
              <SlidersHorizontal />
              <span className={label}>Edit</span>
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={onDelete}
              title="Delete"
              className="text-destructive hover:bg-destructive/10 hover:text-destructive"
            >
              <Trash2 />
              <span className={label}>Delete</span>
            </Button>
          </>
        )}
        <span className="mx-1 h-5 w-px bg-border" aria-hidden />
        <Button
          variant="ghost"
          size="icon"
          className="size-8"
          onClick={onClear}
          aria-label="Clear selection"
          title="Clear selection"
        >
          <X />
        </Button>
      </div>
    </div>
  )
}
