import { Badge } from '~/components/ui/badge'
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '~/components/ui/breadcrumb'
import { Field, FieldLabel, FieldDescription } from '~/components/ui/field'
import { InputGroup, InputGroupAddon, InputGroupInput } from '~/components/ui/input-group'
import { ToggleGroup, ToggleGroupItem } from '~/components/ui/toggle-group'
import { useDecision } from '~/components/confirm-dialog'
import { Checkbox } from '~/components/ui/checkbox'
import { Textarea } from '~/components/ui/textarea'
import { NativeSelect } from '~/components/ui/native-select'
import { LocalTime } from '~/components/local-time'
import { createFileRoute, redirect, useRouter } from '@tanstack/react-router'
import { useState, useEffect } from 'react'
import { ArrowLeft, ArrowDown, ArrowUp, Copy, ExternalLink, Plus, Trash2, Check } from 'lucide-react'
import { toast } from 'sonner'
import { Input } from '~/components/ui/input'
import { Button } from '~/components/ui/button'
import { BioProfile } from '~/components/bio-profile'
import { validBioHandle, parseBio, themes, blocks, blockUrl, visible, type Bio, type Block } from '~/lib/bio'
import { bioEditor, saveBio, managePage } from '~/lib/bio-page'

export const Route = createFileRoute('/dashboard/bio')({
  beforeLoad: ({ context }) => {
    if (context.user.role === 'guest') throw redirect({ to: '/dashboard' })
  },
  validateSearch: (s: Record<string, unknown>) => ({ org: String(s.org ?? ''), page: String(s.page ?? '') }),
  loaderDeps: ({ search }) => search,
  loader: ({ deps }) => bioEditor({ data: deps }),
  component: Editor,
})

function Editor() {
  const { decide } = useDecision()
  const router = useRouter()
  const { page, choices, campaigns, pages, history, submissions, counts, presets } = Route.useLoaderData()
  const { org } = Route.useSearch()
  const path = (id: string) => '/dashboard/bio?' + new URLSearchParams({ org, page: id })
  const [time, setTime] = useState('')
  const manage = async (action: string, value = '') => {
    if (!page) return
    try {
      const result = await managePage({ data: { page: page.id, org, action, value } })
      await router.invalidate()
      toast.success(result || 'Updated')
    } catch (e) {
      toast.error((e as Error).message)
    }
  }
  const { shortBase, user } = Route.useRouteContext()
  const [base, setBase] = useState(shortBase ?? '')
  useEffect(() => {
    if (!shortBase) setBase(window.location.origin)
  }, [shortBase])
  const empty: Bio = { name: user.name.slice(0, 60), about: '', theme: 'Iris', avatar: '', links: [] }
  const [profile, set] = useState(page?.draft ?? empty)
  const next = profile.links
    .flatMap((b) => [b.start, b.end])
    .filter((d): d is string => !!d && Date.parse(d) > Date.now())
    .sort()[0]
  const [handle, rename] = useState(page?.handle ?? '')
  const [busy, saving] = useState(false)
  const [preview, show] = useState(false)
  const addressReady = validBioHandle(handle)
  const url = base + '/bio/' + handle
  function patch(values: Partial<Bio>) {
    set({ ...profile, ...values })
  }
  function move(i: number, j: number) {
    const links = profile.links.slice()
    const [item] = links.splice(i, 1)
    if (j >= 0) links.splice(j, 0, item)
    patch({ links })
  }
  function add(label = '', url = '', type: Block['type'] = 'Button', ref?: string) {
    patch({ links: [...profile.links, { label, url, type, ref }] })
  }
  async function submit(action: string) {
    if (busy) return
    if (
      action === 'delete' &&
      !(await decide('Delete profile', true, 'Delete this profile and release its handle? Your short links will stay.'))
    )
      return
    if (
      action === 'unpublish' &&
      !(await decide('Unpublish page', true, 'Take this page offline and keep your saved draft?'))
    )
      return
    saving(true)
    try {
      const input = { action, handle, profile, page: page?.id ?? 'new', org, revision: page?.revision }
      parseBio(input)
      const id = await saveBio({ data: input })
      if (action === 'delete' || (!page && id)) {
        location.assign(path(id || ''))
        return
      }
      await router.invalidate()

      toast.success(
        action === 'save'
          ? 'Draft saved'
          : action === 'publish'
            ? 'Page published'
            : action === 'delete'
              ? 'Profile deleted'
              : 'Page unpublished',
      )
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      saving(false)
    }
  }
  return (
    <div className="flex min-w-0 flex-col gap-6">
      <Breadcrumb>
        <BreadcrumbList>
          <BreadcrumbItem>
            <BreadcrumbLink href={'/dashboard/tools?org=' + encodeURIComponent(org)}>Tools</BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbPage>Link in bio</BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>
      <div className="flex flex-wrap items-center justify-between gap-3 max-lg:contents">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight sm:text-[1.65rem]">Link in bio</h1>
            <Badge variant={page?.live ? 'secondary' : 'outline'} className="gap-1.5 font-normal">
              <span className={'size-1.5 rounded-full ' + (page?.live ? 'bg-emerald-500' : 'bg-muted-foreground')} />
              {page?.live ? 'Published' : 'Draft'}
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            One page for all your social profiles, projects and updates.
          </p>
        </div>
        <div className="flex flex-wrap gap-2 max-lg:sticky max-lg:top-13 max-lg:z-20 max-lg:border-b max-lg:bg-background/90 max-lg:py-2 max-lg:backdrop-blur-md max-sm:*:flex-1 max-sm:*:px-2">
          <Button variant="outline" size="sm" className="h-9 lg:hidden" onClick={() => show(!preview)}>
            {preview ? 'Edit' : 'Preview'}
          </Button>
          <Button variant="outline" size="sm" className="h-9" disabled={busy || !addressReady} onClick={() => submit('save')}>
            Save draft
          </Button>
          <Button size="sm" className="h-9" disabled={busy || !addressReady} onClick={() => submit('publish')}>
            {page?.live ? 'Publish changes' : 'Publish'}
          </Button>
        </div>
      </div>
      <div className="flex flex-wrap gap-2 text-sm empty:hidden">
        {pages.length > 0 && (
          <NativeSelect
            className="max-w-full"
            aria-label="Switch page"
            value={page?.id ?? 'new'}
            onChange={(e) => location.assign(path(e.target.value))}
          >
            <option value="new">New draft</option>
            {pages.map((p) => (
              <option key={p.id} value={p.id}>
                /bio/{p.handle}
              </option>
            ))}
          </NativeSelect>
        )}
        {page && (
          <Button variant="outline" asChild>
            <a href={path('new')}>New page</a>
          </Button>
        )}
        {page && (
          <details className="w-full rounded-xl border bg-card p-4">
            <summary className="cursor-pointer font-medium">Publishing history, domain and responses</summary>
            <div className="mt-4 grid min-w-0 gap-4">
              <div className="flex flex-wrap gap-2">
                {history.map((v) => (
                  <Button
                    variant="outline"
                    size="sm"
                    key={v.id}
                    onClick={() => {
                      set(v.profile)
                      toast.success('Restored to editor. Publish when ready.')
                    }}
                  >
                    Restore <LocalTime value={v.created} />
                  </Button>
                ))}
              </div>
              <div className="flex flex-wrap gap-2">
                {page.domain ? (
                  <>
                    <span className="break-all">
                      {page.domain} ·{' '}
                      {page.verified ? 'Verified' : 'Add TXT _linkify.' + page.domain + ' = ' + page.code}
                    </span>
                    {!page.verified && <Button onClick={() => manage('verify')}>Verify DNS</Button>}
                    {page.verified && (
                      <Button variant="outline" onClick={() => manage('tls')}>
                        Check HTTPS
                      </Button>
                    )}
                    <Button variant="outline" onClick={() => manage('domain')}>
                      Detach
                    </Button>
                  </>
                ) : (
                  <form
                    className="flex flex-wrap gap-2"
                    onSubmit={(e) => {
                      e.preventDefault()
                      manage('domain', String(new FormData(e.currentTarget).get('host')))
                    }}
                  >
                    <Input className="max-w-60" name="host" placeholder="links.example.com" required />
                    <Button>Connect domain</Button>
                  </form>
                )}
              </div>
              <p>Configure HTTPS on your host before pointing a domain at Linkify.</p>
              <p>
                {counts.map((c) => c.kind + ' · ' + c.count).join(' / ')} · {submissions.length} responses
              </p>
              {submissions.length > 0 && (
                <a
                  download="responses.json"
                  className="text-primary"
                  href={'data:application/json,' + encodeURIComponent(JSON.stringify(submissions))}
                >
                  Export responses
                </a>
              )}
              {submissions.map((r) => (
                <div key={r.id} className="break-all">
                  {r.detail.email} · {r.detail.message}{' '}
                  <Button size="sm" variant="outline" onClick={() => manage('deleteResponse', r.id)}>
                    Delete
                  </Button>
                </div>
              ))}
            </div>
          </details>
        )}
      </div>
      <div className="grid min-w-0 items-start gap-8 lg:grid-cols-[minmax(0,1fr)_24rem]">
        <fieldset disabled={busy} className={(preview ? 'hidden ' : 'grid ') + 'min-w-0 gap-5 text-sm lg:grid'}>
          <div className="grid min-w-0 grid-cols-1 gap-4 rounded-xl border bg-card p-3 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold">Profile</h2>
            </div>
            <Field>
              <FieldLabel htmlFor="bio-handle">
                Page address <span className="text-xs font-normal text-muted-foreground">Required</span>
              </FieldLabel>
              <InputGroup>
                <InputGroupAddon className="url-prefix">
                  <span className="hidden max-w-56 truncate sm:inline">{base}</span>/bio/
                </InputGroupAddon>
                <InputGroupInput
                  id="bio-handle"
                  required
                  aria-describedby="address-hint"
                  aria-invalid={!!handle && !addressReady}
                  placeholder="your-handle"
                  value={handle}
                  disabled={!!page?.live}
                  maxLength={32}
                  onChange={(e) => rename(e.target.value.trim().toLowerCase())}
                />
              </InputGroup>
              {!addressReady ? (
                <FieldDescription id="address-hint" aria-live="polite">
                  {handle
                    ? 'Use 2–32 letters, numbers, dashes or underscores. Start with a letter or number.'
                    : 'Enter an address to save or publish.'}
                </FieldDescription>
              ) : (
                <FieldDescription id="address-hint" className="wrap-anywhere sm:hidden">
                  {base}/bio/{handle}
                </FieldDescription>
              )}
            </Field>
            {page?.live && (
              <div className="flex flex-wrap items-center gap-2">
                <Button variant="outline" size="sm" asChild>
                  <a href={url} target="_blank" rel="noopener">
                    <ExternalLink data-icon="inline-start" />
                    View page
                  </a>
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(url)
                      toast.success('Copied page address')
                    } catch {
                      toast.error('Copy the address from View page.')
                    }
                  }}
                >
                  <Copy data-icon="inline-start" />
                  Copy URL
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  className="ml-auto text-muted-foreground"
                  onClick={() => submit('unpublish')}
                >
                  Unpublish
                </Button>
              </div>
            )}
            <label className="grid gap-1.5 font-medium">
              Display name
              <Input value={profile.name} maxLength={60} onChange={(e) => patch({ name: e.target.value })} />
            </label>
            <label className="grid gap-1.5 font-medium">
              Bio
              <Textarea
                className="rounded-md border bg-background p-2 font-normal"
                rows={3}
                placeholder="What do you make or share?"
                maxLength={200}
                value={profile.about}
                onChange={(e) => patch({ about: e.target.value })}
              />
            </label>
            <label className="grid gap-1.5 font-medium">
              Profile image URL (optional)
              <Input
                type="url"
                placeholder="https://…"
                value={profile.avatar}
                onChange={(e) => patch({ avatar: e.target.value })}
              />
            </label>
            <div className="flex flex-wrap items-center gap-3">
              <span className="font-medium">Theme</span>
              <ToggleGroup
                type="single"
                className="grid w-full grid-cols-2 sm:flex sm:flex-wrap"
                aria-label="Profile theme"
                value={profile.colors ? '' : profile.theme}
                onValueChange={(theme) => {
                  if (theme) patch({ theme: theme as Bio['theme'], colors: undefined })
                }}
              >
                {(Object.keys(themes) as Bio['theme'][]).map((theme) => (
                  <ToggleGroupItem
                    value={theme}
                    key={theme}
                    className="flex h-10 cursor-pointer items-center justify-start gap-2 rounded-full border py-1 pr-3 pl-1 data-[state=on]:border-brand data-[state=on]:bg-brand/10 data-[state=on]:ring-1 data-[state=on]:ring-brand"
                  >
                    <span
                      className="grid size-6 place-items-center rounded-full"
                      style={{
                        background: `linear-gradient(135deg, ${themes[theme][0]} 50%, ${themes[theme][3]} 50%)`,
                        color: themes[theme][1],
                      }}
                    >
                      {!profile.colors && profile.theme === theme && <Check size={16} />}
                    </span>
                    {theme}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
            </div>
            {presets.map((t) => (
              <Button variant="outline" key={t.name} onClick={() => patch({ colors: t.colors })}>
                {t.name}
              </Button>
            ))}
            <label>
              <Checkbox
                checked={!!profile.hideBrand}
                onCheckedChange={(checked) => patch({ hideBrand: checked === true })}
              />{' '}
              Hide Linkify branding
            </label>
            <label>
              <Checkbox
                checked={!!profile.measure}
                onCheckedChange={(checked) => patch({ measure: checked === true })}
              />{' '}
              Measure visits, clicks and signups
            </label>
          </div>
          <div className="min-w-0 divide-y rounded-xl border bg-card px-5">
            <div className="flex flex-wrap items-center justify-between gap-3 py-4">
              <h2 className="text-base font-semibold">Links</h2>
              <div className="flex min-w-0 flex-wrap gap-2">
                {!!choices.length && (
                  <NativeSelect
                    aria-label="Add short link"
                    className="max-w-40"
                    value=""
                    disabled={profile.links.length >= 20}
                    onChange={(e) => {
                      const c = choices.find((c) => c.code === e.target.value)
                      if (c) add(c.title || c.code, base + '/' + c.code, 'Button', c.id)
                    }}
                  >
                    <option value="" disabled>
                      Add short link
                    </option>
                    {choices.map((c) => (
                      <option key={c.code} value={c.code}>
                        /{c.code} {c.title}
                      </option>
                    ))}
                  </NativeSelect>
                )}
                {!!campaigns.length && (
                  <NativeSelect
                    aria-label="Add campaign"
                    value=""
                    className="max-w-40"
                    disabled={profile.links.length >= 20}
                    onChange={(e) => {
                      const c = campaigns.find((v) => v.id === e.target.value)
                      if (c) add(c.name.slice(0, 80), location.origin + '/c/' + c.id + '?via=bio', 'Button')
                    }}
                  >
                    <option disabled value="">
                      Add campaign
                    </option>
                    {campaigns.map((c) => (
                      <option value={c.id} key={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </NativeSelect>
                )}
                <NativeSelect
                  aria-label="Add block"
                  className="max-w-36"
                  value=""
                  disabled={profile.links.length >= 20}
                  onChange={(e) => add('', '', e.target.value as Block['type'])}
                >
                  <option value="" disabled>
                    Add block
                  </option>
                  {blocks.slice(1).map((b) => (
                    <option key={b}>{b}</option>
                  ))}
                </NativeSelect>
                <Button size="sm" variant="outline" disabled={profile.links.length >= 20} onClick={() => add()}>
                  <Plus />
                  Add link
                </Button>
              </div>
            </div>
            {profile.links.map((item, i) => (
              <div
                key={i}
                draggable
                onDragStart={(e) => e.dataTransfer.setData('application/linkify', String(i))}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault()
                  const n = e.dataTransfer.getData('application/linkify')
                  if (n && profile.links[+n]) move(+n, i)
                }}
                className="flex flex-wrap items-center gap-2 py-4"
              >
                <div className="w-full text-xs font-medium text-muted-foreground">
                  {i + 1} · {item.type ?? 'Button'}{' '}
                  {item.ref && !choices.some((c) => c.id === item.ref) && '· Check managed link'}
                </div>
                <div className="grid min-w-0 flex-[1_1_15rem] gap-2">
                  {(['label', 'url'] as const)
                    .filter((k) => k === 'label' || blockUrl(item.type ?? 'Button'))
                    .map((k) => (
                      <Input
                        key={k}
                        aria-label={(k === 'label' ? 'Title ' : 'URL ') + (i + 1)}
                        placeholder={k === 'label' ? 'Link title' : 'https://…'}
                        maxLength={k === 'label' ? (item.type === 'Text' ? 500 : 80) : 2048}
                        value={item[k]}
                        onChange={(e) =>
                          patch({
                            links: profile.links.map((x, j) =>
                              i === j ? { ...x, [k]: e.target.value, ref: k === 'url' ? undefined : x.ref } : x,
                            ),
                          })
                        }
                      />
                    ))}
                </div>
                <div className="ml-auto flex">
                  {[ArrowUp, ArrowDown, Trash2].map((Icon, j) => (
                    <Button
                      variant="ghost"
                      size="icon"
                      key={j}
                      aria-label={['Move up', 'Move down', 'Remove'][j] + ' link ' + (i + 1)}
                      disabled={j === 0 ? i === 0 : j === 1 && i === profile.links.length - 1}
                      onClick={() => move(i, [i - 1, i + 1, -1][j])}
                    >
                      <Icon />
                    </Button>
                  ))}
                </div>
                <details className="w-full text-xs">
                  <summary className="cursor-pointer text-primary">
                    {item.start || item.end
                      ? 'Scheduled · ' + (item.start || 'Now') + ' – ' + (item.end || 'No expiry')
                      : 'Schedule visibility'}
                  </summary>
                  <div className="flex flex-wrap gap-2">
                    {(['start', 'end'] as const).map((k) => (
                      <label key={k}>
                        {k} (UTC)
                        <Input
                          type="datetime-local"
                          value={item[k]?.slice(0, 16) ?? ''}
                          onChange={(e) =>
                            patch({
                              links: profile.links.map((x, j) =>
                                i === j ? { ...x, [k]: e.target.value ? e.target.value + 'Z' : '' } : x,
                              ),
                            })
                          }
                        />
                      </label>
                    ))}
                  </div>
                </details>
              </div>
            ))}
            <p className="py-4 text-muted-foreground">
              Add up to 20 blocks. Use a short link to track clicks in Linkify.
            </p>
          </div>
          {page && (
            <Button variant="ghost" className="w-fit cursor-pointer text-destructive" onClick={() => submit('delete')}>
              Delete profile
            </Button>
          )}
        </fieldset>
        <aside
          className={
            (preview ? 'block ' : 'hidden ') +
            'min-w-0 overflow-hidden rounded-[2rem] border-4 border-foreground/10 bg-card shadow-lg lg:sticky lg:top-20 lg:block'
          }
          aria-label="Live preview"
        >
          <div className="flex items-center justify-between border-b bg-muted/40 px-4 py-2.5">
            <span className="text-[11px] font-medium text-muted-foreground">Live preview</span>
            <span className="font-mono text-[11px] text-muted-foreground">/bio/{handle || 'handle'}</span>
          </div>
          <label className="flex flex-col gap-1.5 border-b bg-card px-4 py-3 text-xs text-muted-foreground">
            <span className="font-medium text-foreground">Preview at local time</span>
            {next && (
              <span>
                Next change · <LocalTime value={next} />
              </span>
            )}
            <Input type="datetime-local" value={time} onChange={(e) => setTime(e.target.value)} />
          </label>
          <BioProfile
            profile={{
              ...profile,
              links: profile.links.filter((b) => visible(b, time ? Date.parse(time) : Date.now())),
            }}
            preview
          />
        </aside>
      </div>
    </div>
  )
}
