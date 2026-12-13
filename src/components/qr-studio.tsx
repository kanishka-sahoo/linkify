import { Segmented } from './ui/segmented'
import { useDecision } from '~/components/confirm-dialog'
import { Checkbox } from '~/components/ui/checkbox'
import { Textarea } from '~/components/ui/textarea'
import { NativeSelect } from '~/components/ui/native-select'
import { nanoid } from 'nanoid'
import { useEffect, useRef, useState, useMemo } from 'react'
import { QrCode, Download, MapPin, Layers, Check } from 'lucide-react'
import { toast } from 'sonner'
import { Input } from './ui/input'
import { Button } from './ui/button'
import { standardDesign, payload, payloadFields, qrRows, checkDesign, type Kind, type Design } from '~/lib/qr-studio'
import { artwork, imageUrl, exportArt, logoData } from '~/lib/qr-render'
import type { studioData } from '~/lib/studio.server'

type Data = Awaited<ReturnType<typeof studioData>>
type Params = Record<string, string>
const field = 'w-full min-w-0 rounded-md border bg-background px-2 py-2 text-sm'
const row = 'flex flex-wrap items-center gap-2'
const hint = 'text-sm text-muted-foreground'
function download(blob: Blob, name: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 30000)
}
function failure(e: unknown) {
  toast.error((e as Error).message)
}
async function call(org: string, action: string, fields: Params = {}) {
  const res = await fetch('/api/workspace', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ ...fields, action, org }),
  })
  const result = await res.json()
  if (!res.ok) throw Error(result.error || 'Unable to open QR Studio')
  return result
}
function Styles({ style, set }: { style: Design; set: (s: Design) => void }) {
  const patch = (part: Partial<Design>) => set({ ...style, ...part })
  return (
    <div className="grid min-w-0 grid-cols-1 gap-4">
      <div className={row}>
        <label className={row}>
          <Input
            className="w-12 cursor-pointer p-1"
            type="color"
            value={style.ink}
            onChange={(e) => patch({ ink: e.target.value })}
          />
          Ink
        </label>
        <label className={row}>
          <Checkbox checked={style.gradient} onCheckedChange={(checked) => patch({ gradient: checked === true })} />
          Gradient
        </label>
        {style.gradient && (
          <Input
            className="w-12 cursor-pointer p-1"
            type="color"
            aria-label="End colour"
            value={style.end}
            onChange={(e) => patch({ end: e.target.value })}
          />
        )}
        <label className={row}>
          <Checkbox checked={style.frame} onCheckedChange={(checked) => patch({ frame: checked === true })} />
          Frame
        </label>
      </div>
      <label className="grid gap-1">
        Caption
        <Input
          maxLength={32}
          placeholder="Scan for the menu"
          value={style.caption}
          onChange={(e) => patch({ caption: e.target.value })}
        />
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label>
          Width (mm)
          <Input
            type="number"
            min={20}
            max={150}
            value={style.mm || ''}
            onChange={(e) => patch({ mm: +e.target.value })}
          />
        </label>
        <label>
          Margin (modules)
          <Input
            type="number"
            min={4}
            max={12}
            value={style.margin || ''}
            onChange={(e) => patch({ margin: +e.target.value })}
          />
        </label>
      </div>
      <label className="grid min-w-0 grid-cols-1 gap-1">
        Centre logo
        <Input
          type="file"
          className="min-w-0"
          accept="image/png,image/jpeg,image/webp"
          onChange={async (e) => {
            const file = e.target.files?.[0]
            if (!file) return
            e.target.value = ''
            try {
              patch({ logo: await logoData(file) })
            } catch (err) {
              failure(err)
            }
          }}
        />
      </label>
      {style.logo && (
        <Button variant="outline" onClick={() => patch({ logo: '' })}>
          Remove logo
        </Button>
      )}
    </div>
  )
}
function Batch({ style, org }: { style: Design; org: string }) {
  const [csv, change] = useState('')
  const [progress, setProgress] = useState(0)
  const [running, setRunning] = useState(false)
  const stop = useRef(false)
  const files = useRef<Record<string, Uint8Array>>({})
  const key = JSON.stringify(style)
  useEffect(() => {
    stop.current = true
    files.current = {}
    setProgress(0)
  }, [csv, key])
  useEffect(
    () => () => {
      stop.current = true
    },
    [],
  )
  const preview = useMemo(() => {
    if (!csv) return { rows: [], error: '' }
    try {
      return {
        rows: qrRows(csv).map((r) => {
          if (!r.error)
            try {
              artwork(r.url, style)
            } catch (e) {
              r.error = (e as Error).message
            }
          return r
        }),
        error: '',
      }
    } catch (e) {
      return { rows: [], error: (e as Error).message }
    }
  }, [csv, key])
  async function generate() {
    setRunning(true)
    stop.current = false
    const batch = files.current
    try {
      const { zipSync, strToU8 } = await import('fflate')
      for (let i = progress; i < preview.rows.length; i++) {
        if (stop.current) return
        if (i % 10 === 0 || i === progress) await call(org, 'studioCheck')
        const r = preview.rows[i]
        batch['code-' + r.row + '.svg'] = strToU8(artwork(r.url, style).svg)
        setProgress(i + 1)
        await new Promise((resolve) => setTimeout(resolve, 12))
      }
      if (stop.current) return
      await call(org, 'studioCheck')
      if (stop.current) return
      batch['manifest.json'] = strToU8(
        JSON.stringify(
          preview.rows.map((r) => ({ name: r.name, file: 'code-' + r.row + '.svg', url: r.url })),
          null,
          2,
        ),
      )
      download(new Blob([new Uint8Array(zipSync(batch))], { type: 'application/zip' }), 'qr-batch.zip')
    } catch (e) {
      failure(e)
    } finally {
      setRunning(false)
    }
  }
  return (
    <div className="grid min-w-0 grid-cols-1 gap-4 py-4">
      <h3 className="font-semibold">Batch export</h3>
      <p className={hint}>
        Use the current design for up to 100 URLs. Each row produces a static SVG. Paste short URLs for editable
        destinations. Pause and resume here before leaving this tab.
      </p>
      <Input
        type="file"
        accept=".csv,text/csv"
        className="min-w-0"
        disabled={running}
        aria-label="Upload CSV"
        onChange={async (e) => {
          const f = e.target.files?.[0]
          if (f) {
            if (f.size > 150000) return toast.error('Use a CSV under 150 KB')
            change(await f.text())
          }
        }}
      />
      <Textarea
        className={field}
        disabled={running}
        rows={5}
        aria-label="CSV data"
        value={csv}
        maxLength={150000}
        placeholder={'name,url\nLobby,https://example.com/menu'}
        onChange={(e) => change(e.target.value)}
      />
      {preview.error && <p role="alert">{preview.error}</p>}
      <ol className="max-h-60 divide-y overflow-auto">
        {preview.rows.map((r) => (
          <li className="break-all py-2" key={r.row}>
            Row {r.row} · {r.name} · {r.error ? <strong className="text-destructive">{r.error}</strong> : r.url}
          </li>
        ))}
      </ol>
      <p role="status">
        {progress} / {preview.rows.length} generated
      </p>
      {running ? (
        <Button onClick={() => (stop.current = true)}>Pause</Button>
      ) : (
        <Button disabled={!preview.rows.length || preview.rows.some((r) => r.error)} onClick={generate}>
          {progress && progress < preview.rows.length ? 'Resume' : 'Download ZIP with manifest'}
        </Button>
      )}
    </div>
  )
}
export default function QRStudio({
  org,
  user,
  base,
  initial,
}: {
  org: string
  user: string
  base: string
  initial: string
}) {
  const { decide } = useDecision()
  const [data, setData] = useState<Data>()
  const [error, setError] = useState('')
  const [tab, choose] = useState('Create')
  const [style, set] = useState(standardDesign)
  const [presets, templates] = useState<{ name: string; style: Design }[]>([])
  useEffect(() => {
    let active = true
    fetch('/api/tools', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ org, action: 'templates' }),
    })
      .then((r) => r.json())
      .then((v) => {
        if (active && Array.isArray(v)) templates(v)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [org])
  const [design, pick] = useState('')
  const [name, rename] = useState('')
  const [link, select] = useState('')
  const [placement, print] = useState<Pick<Data['inventory'][number], 'label' | 'id' | 'linkId' | 'code'>>()
  const [kind, mode] = useState<Kind | 'Dynamic'>('Dynamic')
  const [values, update] = useState<string[]>([])
  useEffect(() => {
    const campaign = new URLSearchParams(location.search).get('campaign')
    if (campaign && /^[a-zA-Z0-9_-]{21}$/.test(campaign)) {
      mode('URL')
      update([location.origin + '/c/' + campaign + '?via=qr'])
    }
  }, [])
  const [busy, working] = useState(false)
  const [query, filter] = useState<Params>({ search: initial })
  const [version, refresh] = useState(0)
  const [job, newJob] = useState(() => nanoid())
  const previewRef = useRef<HTMLElement>(null)
  const editorRef = useRef<HTMLFieldSetElement>(null)
  const reveal = () => previewRef.current?.scrollIntoView({ block: 'start' })
  useEffect(() => {
    let current = true
    call(org, 'studioLoad', query)
      .then((d: Data) => {
        if (!current) return
        setData(d)
        setError('')
        select((id) =>
          d.targets.some((t) => t.id === id)
            ? id
            : d.targets.find((t) => t.code === initial)?.id || d.targets[0]?.id || '',
        )
      })
      .catch((e) => {
        if (current) setError(e.message)
      })
    return () => {
      current = false
    }
  }, [org, query, version])
  const target = data?.targets.find((t) => t.id === link)
  const selected = data?.designs.find((d) => d.id === design)
  const preview = useMemo(() => {
    try {
      const value =
        tab === 'Batch'
          ? 'https://example.com/'
          : kind === 'Dynamic'
            ? placement
              ? base + '/q/' + placement.id
              : target
                ? base + '/' + target.code
                : ''
            : payload(kind, values)
      if (!value) return { error: 'Select a short link or choose a static format.' }
      return { art: artwork(value, style), address: tab !== 'Batch' && kind === 'Dynamic' ? value : '' }
    } catch (e) {
      return { error: (e as Error).message }
    }
  }, [tab, kind, values, style, placement, target, base])
  if (error)
    return (
      <p role="alert">
        {error}{' '}
        <Button variant="outline" onClick={() => refresh((v) => v + 1)}>
          Retry
        </Button>
      </p>
    )
  if (!data) return <p>Loading designs…</p>
  function load(id: string) {
    const design = data?.designs.find((x) => x.id === id)
    set(design?.style ?? standardDesign)
    pick(design?.id ?? '')
    rename(design?.name ?? '')
  }
  async function run(action: string, params: Params, after?: (id: string) => void) {
    if (busy) return
    working(true)
    try {
      const r = await call(org, action, params)
      after?.(r.id)
      refresh((v) => v + 1)
      toast.success('Saved')
    } catch (e) {
      failure(e)
    } finally {
      working(false)
    }
  }
  async function save(format: string) {
    if (!preview.art) return
    working(true)
    try {
      await call(
        org,
        'studioCheck',
        kind === 'Dynamic' ? { link: placement?.linkId ?? link, placement: placement?.id ?? '' } : {},
      )
      download(await exportArt(preview.art, format), 'linkify-qr.' + format)
    } catch (e) {
      failure(e)
    } finally {
      working(false)
    }
  }
  function showPlacement(p: Data['inventory'][number]) {
    print(p)
    mode('Dynamic')
    update([])
    choose('Create')
    load(p.design ?? '')
    requestAnimationFrame(reveal)
  }
  return (
    <fieldset ref={editorRef} disabled={busy} className="grid min-w-0 scroll-mt-20 grid-cols-1 gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-lg font-semibold">
          <QrCode className="size-5 text-primary" />
          QR Studio
        </h2>
        {tab !== 'Inventory' && (
          <Button size="sm" variant="outline" className="lg:hidden" onClick={reveal}>
            Preview ↓
          </Button>
        )}
        <Segmented
          label="Studio view"
          value={tab}
          onChange={choose}
          options={['Create', 'Batch', 'Inventory'].map((value) => ({ value, label: value }))}
        />
      </div>
      {tab === 'Inventory' ? (
        <section className="grid min-w-0 grid-cols-1 gap-4">
          <p className={hint}>
            Manage your printed codes. QR visits count successful redirects through placement URLs, including shared
            copies. Other visits use the regular link. Counts cover retained click records.
          </p>
          <form
            className={row}
            onSubmit={(e) => {
              e.preventDefault()
              filter({ ...query, find: String(new FormData(e.currentTarget).get('find')), cursor: '' })
            }}
          >
            <Input name="find" placeholder="Location, run or code" defaultValue={query.find} className="max-w-xs" />
            <Button variant="outline">Search inventory</Button>
          </form>
          {!data.inventory.length && (
            <p>No matching placements. Choose a managed short link under Create to register a print run.</p>
          )}
          <ul className="divide-y">
            {data.inventory.map((p) => (
              <li key={p.id} className="grid gap-2 py-4 [overflow-wrap:anywhere]">
                <strong>
                  {p.label} · /{p.code}
                </strong>
                <p>
                  {p.run ?? 'Legacy placement'} · {p.owner} · {p.quantity ?? 'Unknown quantity'} copies
                </p>
                <p className={hint}>
                  {p.verified ? 'Verified ' + new Date(p.verified).toLocaleDateString() : 'Not verified'}
                  {p.visits !== null ? ' · ' + p.visits + ' QR visits · ' + p.ordinary + ' other visits' : ''}
                </p>
                <p>
                  {p.retired
                    ? 'Retired · replace printed codes'
                    : !p.base
                      ? 'Untracked · create a print run to track visits'
                      : p.base !== base
                        ? 'Domain changed · reprint or keep the old domain active'
                        : p.changed
                          ? 'Destination changed · verify the new destination. The printed URL still works.'
                          : 'Dynamic · no reprint needed for destination changes'}
                </p>
                {!p.retired && (
                  <div className={row}>
                    {p.base && (
                      <Button size="sm" variant="outline" onClick={() => showPlacement(p)}>
                        View QR
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => run('studioVerify', { link: p.linkId, resource: p.id })}
                    >
                      <Check />
                      Mark verified
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={async () =>
                        (await decide(
                          'Retire placement',
                          true,
                          'Retire this placement? Its QR URL will stop working.',
                        )) && run('studioRetire', { link: p.linkId, resource: p.id }, () => print(undefined))
                      }
                    >
                      Retire
                    </Button>
                  </div>
                )}
              </li>
            ))}
          </ul>
          <div className={row}>
            {query.cursor && <Button onClick={() => filter({ ...query, cursor: '' })}>First page</Button>}
            {data.cursor && <Button onClick={() => filter({ ...query, cursor: data.cursor! })}>Next page</Button>}
          </div>
        </section>
      ) : (
        <div className="grid min-w-0 grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <div className="grid min-w-0 grid-cols-1 gap-5">
            {tab === 'Batch' ? (
              <Batch style={style} org={org} />
            ) : (
              <section className="grid min-w-0 grid-cols-1 gap-3">
                <label className="grid gap-1 font-medium">
                  Content
                  <NativeSelect
                    className="w-full"
                    value={kind}
                    onChange={(e) => {
                      mode(e.target.value as Kind | 'Dynamic')
                      update([])
                      print(undefined)
                    }}
                  >
                    <option value="Dynamic">Dynamic short link</option>
                    {Object.keys(payloadFields).map((k) => (
                      <option key={k} value={k}>
                        Static · {k}
                      </option>
                    ))}
                  </NativeSelect>
                </label>
                {kind === 'Dynamic' ? (
                  placement ? (
                    <div className="grid gap-2">
                      <strong className="break-all">
                        {placement.label} · /{placement.code}
                      </strong>
                      <Button variant="outline" onClick={() => print(undefined)}>
                        Choose another link
                      </Button>
                    </div>
                  ) : (
                    <>
                      <NativeSelect
                        aria-label="Short link"
                        className="w-full"
                        value={link}
                        onChange={(e) => select(e.target.value)}
                      >
                        {!target && <option value="">No matching short links</option>}
                        {data.targets.map((t) => (
                          <option key={t.id} value={t.id}>
                            /{t.code} {t.title}
                          </option>
                        ))}
                      </NativeSelect>
                      <details>
                        <summary className="cursor-pointer text-primary">Find another link</summary>
                        <form
                          className={row + ' mt-2'}
                          onSubmit={(e) => {
                            e.preventDefault()
                            filter({ ...query, search: String(new FormData(e.currentTarget).get('search')), after: '' })
                          }}
                        >
                          <Input className="max-w-xs" name="search" placeholder="Code or title" />
                          <Button variant="outline">Search</Button>
                          {data.next && (
                            <Button type="button" onClick={() => filter({ ...query, after: data.next! })}>
                              Next links
                            </Button>
                          )}
                        </form>
                      </details>
                      <p className={hint}>
                        The destination can change. Register a print run for a distinct, trackable URL before printing.
                      </p>
                    </>
                  )
                ) : (
                  <>
                    {payloadFields[kind].map((label, i) => (
                      <label className="grid min-w-0 gap-1" key={label}>
                        {label}
                        <Input
                          className="min-w-0"
                          autoComplete="off"
                          type={label === 'Password' ? 'password' : label.includes('UTC') ? 'datetime-local' : 'text'}
                          value={values[i] ?? ''}
                          onChange={(e) => {
                            const next = Array.from(
                              { length: payloadFields[kind].length },
                              (_, index) => values[index] ?? '',
                            )
                            next[i] = e.target.value
                            update(next)
                          }}
                        />
                      </label>
                    ))}
                    <p className={hint}>
                      Static codes cannot be edited or tracked. Anyone with the image can read its contents.{' '}
                      {kind === 'Wi-Fi' ? 'Leave the password empty only for an open network.' : ''}
                    </p>
                  </>
                )}
              </section>
            )}
            <div className="grid min-w-0 grid-cols-1 gap-4 border-t pt-4">
              <h3 className="flex items-center gap-2 font-semibold">
                <Layers size={17} />
                Design
              </h3>
              <NativeSelect
                aria-label="Saved designs"
                className="w-full"
                value={design}
                onChange={(e) => load(e.target.value)}
              >
                <option value="">New design</option>
                {data.designs.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </NativeSelect>
              {presets.map((p) => (
                <Button
                  variant="outline"
                  key={p.name}
                  onClick={() => {
                    pick('')
                    rename(p.name)
                    set(p.style)
                  }}
                >
                  Apply {p.name}
                </Button>
              ))}
              <Styles style={style} set={set} />
              <div className={row}>
                <Input
                  className="max-w-52"
                  placeholder="Design name"
                  value={name}
                  onChange={(e) => rename(e.target.value)}
                  maxLength={80}
                />
                <Button
                  variant="outline"
                  disabled={!name.trim()}
                  onClick={() => {
                    try {
                      run(
                        'studioSave',
                        {
                          name,
                          style: JSON.stringify(checkDesign(style)),
                          resource: selected?.userId === user ? design : '',
                          revision: String(selected?.revision ?? 1),
                        },
                        pick,
                      )
                    } catch (e) {
                      failure(e)
                    }
                  }}
                >
                  {selected?.userId === user ? 'Update design' : 'Save design'}
                </Button>
                {selected?.userId === user && (
                  <Button
                    variant="outline"
                    onClick={async () =>
                      (await decide('Delete design', true, 'Delete this design? Printed codes stay active.')) &&
                      run('studioDelete', { resource: design, revision: String(selected.revision) }, () => load(''))
                    }
                  >
                    Delete design
                  </Button>
                )}
              </div>
              <p className={hint}>
                Only the design, logo and caption are saved{org ? ' and shared with workspace members' : ''}. Keep
                sensitive details out of captions.
              </p>
            </div>
            {tab === 'Create' && kind === 'Dynamic' && !placement && target?.manage && (
              <details className="border-t pt-4">
                <summary className="cursor-pointer font-semibold">Register a print run</summary>
                <form
                  className="mt-4 grid min-w-0 grid-cols-1 gap-3"
                  onSubmit={(e) => {
                    e.preventDefault()
                    const fields = Object.fromEntries(new FormData(e.currentTarget)) as Params
                    run('studioPlace', { ...fields, link, design, job }, (id) => {
                      newJob(nanoid())
                      requestAnimationFrame(reveal)
                      print({ id, label: fields.label, linkId: link, code: target.code })
                      filter({ ...query, find: '', cursor: '' })
                    })
                  }}
                >
                  <Input required maxLength={80} name="label" placeholder="Location" />
                  <Input required maxLength={80} name="run" placeholder="Print run" />
                  <Input required maxLength={80} name="owner" placeholder="Responsible person" />
                  <Input required type="number" min="1" max="10000000" name="quantity" placeholder="Quantity" />
                  <Button>
                    <MapPin />
                    Create placement QR
                  </Button>
                </form>
              </details>
            )}
          </div>
          <aside
            ref={previewRef}
            className="grid scroll-mt-20 min-w-0 grid-cols-1 gap-4 rounded-xl border bg-muted/50 p-4 lg:sticky lg:top-20"
          >
            <h3 className="font-semibold">
              {tab === 'Batch' ? 'Design preview' : placement ? 'Placement QR' : 'Preview'}
            </h3>
            {preview.art ? (
              <>
                <div className="rounded-lg border bg-white p-2">
                  <img className="mx-auto h-auto w-full max-w-72" alt="QR preview" src={imageUrl(preview.art.svg)} />
                </div>
                <p className={hint}>
                  {preview.art.mm} mm wide · {(preview.art.mm / preview.art.n).toFixed(2)} mm per module
                </p>
                {preview.address && <p className="break-all font-mono text-xs">{preview.address}</p>}
                {tab === 'Create' && (
                  <div className={row}>
                    {['png', 'svg', 'pdf'].map((f) => (
                      <Button size="sm" variant={f === 'png' ? 'default' : 'outline'} key={f} onClick={() => save(f)}>
                        <Download />
                        {f.toUpperCase()}
                      </Button>
                    ))}
                  </div>
                )}
                <p className={hint}>Test a printed sample with your phone before a full run.</p>
              </>
            ) : (
              <p role="status">{preview.error}</p>
            )}
            <Button className="lg:hidden" variant="outline" onClick={() => editorRef.current?.scrollIntoView()}>
              Back to editor ↑
            </Button>
          </aside>
        </div>
      )}
    </fieldset>
  )
}
