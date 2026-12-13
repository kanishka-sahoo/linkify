import { AuthShell } from './auth-shell'
import { Card, CardHeader, CardTitle, CardContent } from './ui/card'
import { Field, FieldLabel } from './ui/field'
import { Alert, AlertDescription } from './ui/alert'
import { PasswordInput } from './password-input'
import { useDecision } from '~/components/confirm-dialog'
import { Checkbox } from '~/components/ui/checkbox'
import { Textarea } from '~/components/ui/textarea'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Button } from './ui/button'
import { Input } from './ui/input'
import { LockKeyhole, Copy } from 'lucide-react'
const field = 'w-full min-w-0 rounded-lg border bg-background p-3'
function encode(bytes: Uint8Array) {
  let text = ''
  for (let i = 0; i < bytes.length; i += 16384) text += String.fromCharCode(...bytes.slice(i, i + 16384))
  return btoa(text).replaceAll('/', '_').replaceAll('+', '-').replaceAll('=', '')
}
function decode(s: string) {
  return Uint8Array.from(atob(s.replaceAll('_', '/').replaceAll('-', '+')), (c) => c.charCodeAt(0))
}
async function send(action: string, params = {}) {
  const res = await fetch('/api/shares', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ action, ...params }),
  })
  const result = await res.json()
  if (!res.ok) throw Error(result.error)
  return result
}
function copy(value: string) {
  navigator.clipboard
    .writeText(value)
    .then(() => toast.success('Copied'))
    .catch(() => toast.error('Copy the address manually'))
}
type Bundle = { note: string; links: string[]; files: { name: string; data: string }[] }
export function Reveal({ id }: { id: string }) {
  const [bundle, set] = useState<Bundle>()
  const [error, warn] = useState('')
  const [busy, work] = useState(false)
  return (
    <AuthShell>
      <Card className="w-full max-w-lg [overflow-wrap:anywhere]">
        <CardHeader>
          <CardTitle className="flex items-center gap-3">
            <LockKeyhole className="text-brand-ink" />
            <h1 className="text-2xl font-semibold">Secure share</h1>
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4">
          {bundle ? (
            <>
              <p className="whitespace-pre-wrap">{bundle.note}</p>
              {bundle.links.map(
                (v, i) =>
                  /^https?:\/\//i.test(v) && (
                    <a className="text-primary underline" key={i} href={v} rel="noreferrer" target="_blank">
                      {v}
                    </a>
                  ),
              )}
              {bundle.files.map((f, i) => (
                <Button
                  key={i}
                  variant="outline"
                  className="truncate"
                  onClick={() => {
                    const a = document.createElement('a')
                    a.href = URL.createObjectURL(new Blob([decode(f.data)], { type: 'application/octet-stream' }))
                    a.download = f.name.replace(/[^\w. -]/g, '_')
                    a.click()
                    setTimeout(() => URL.revokeObjectURL(a.href), 30000)
                  }}
                >
                  Download {f.name}
                </Button>
              ))}
              <Button onClick={() => set(undefined)}>Hide contents</Button>
            </>
          ) : (
            <form
              className="grid gap-4"
              onSubmit={async (e) => {
                e.preventDefault()
                work(true)
                warn('')
                try {
                  const fragment = location.hash.slice(1)
                  const { value, encrypted } = await send('reveal', {
                    id,
                    password: new FormData(e.currentTarget).get('password'),
                    hasKey: fragment ? 'yes' : 'no',
                  })
                  let raw = value
                  if (encrypted) {
                    const [iv, body] = value.split('.')
                    const key = await crypto.subtle.importKey('raw', decode(fragment), 'AES-GCM', false, ['decrypt'])
                    raw = new TextDecoder().decode(
                      await crypto.subtle.decrypt({ name: 'AES-GCM', iv: decode(iv) }, key, decode(body)),
                    )
                  }
                  const data = JSON.parse(raw)
                  if (
                    typeof data.note !== 'string' ||
                    !Array.isArray(data.files) ||
                    !Array.isArray(data.links) ||
                    data.links.length > 20 ||
                    data.files.length > 10 ||
                    data.links.some((v: unknown) => typeof v !== 'string' || !/^https?:\/\//i.test(v)) ||
                    data.files.some(
                      (f: Bundle['files'][number]) =>
                        typeof f?.name !== 'string' || typeof f.data !== 'string' || !/^[\w-]+$/.test(f.data),
                    )
                  )
                    throw Error('Invalid share')
                  set(data)
                } catch {
                  warn('Check the full URL, password and recipient account. This share may have expired.')
                } finally {
                  work(false)
                }
              }}
            >
              <p>
                Revealing consumes one use. Save any attachments before leaving. For restricted shares, sign in with a
                verified email first.
              </p>
              <Field>
                <FieldLabel htmlFor="share-password">Password (if required)</FieldLabel>
                <PasswordInput id="share-password" name="password" />
              </Field>
              <Button disabled={busy}>Reveal contents</Button>
              <a href="/login" target="_blank" rel="noreferrer" className="text-primary">
                Open sign-in in a new tab
              </a>
              {error && (
                <Alert variant="destructive">
                  <AlertDescription>{error}</AlertDescription>
                </Alert>
              )}
            </form>
          )}
        </CardContent>
      </Card>
    </AuthShell>
  )
}
export function Shares() {
  const { decide } = useDecision()
  const [items, set] = useState<{ id: string; name: string; remaining: number; expires: string; encrypted: boolean }[]>(
    [],
  )
  const [url, link] = useState('')
  const [busy, work] = useState(false)
  const load = () =>
    send('list')
      .then((v) => set(v.shares))
      .catch((e) => toast.error(e.message))
  useEffect(() => {
    void load()
  }, [])
  return (
    <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
      <form
        className="grid min-w-0 grid-cols-1 gap-4 rounded-xl border bg-card p-5"
        onSubmit={async (e) => {
          e.preventDefault()
          const form = e.currentTarget,
            d = new FormData(form)
          work(true)
          link('')
          try {
            const files = d.getAll('files').filter((f): f is File => f instanceof File && f.size > 0)
            if (files.length > 10 || files.reduce((s, f) => s + f.size, 0) > 1500000)
              throw Error('Choose up to 10 files totalling 1.5 MB')
            const links = String(d.get('links'))
              .split(/\s+/)
              .filter(Boolean)
              .map((v) => {
                if (!/^https?:\/\//i.test(v)) throw Error('Use HTTP or HTTPS links')
                return new URL(v).href
              })
            if (!files.length && !links.length && !d.get('note')) throw Error('Add content first')
            let value = JSON.stringify({
              note: d.get('note'),
              links,
              files: await Promise.all(
                files.map(async (f) => ({ name: f.name, data: encode(new Uint8Array(await f.arrayBuffer())) })),
              ),
            })
            let fragment = ''
            if (d.has('encrypt')) {
              const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt'])
              const iv = crypto.getRandomValues(new Uint8Array(12))
              value =
                encode(iv) +
                '.' +
                encode(
                  new Uint8Array(
                    await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(value)),
                  ),
                )
              fragment = '#' + encode(new Uint8Array(await crypto.subtle.exportKey('raw', key)))
            }
            const { id } = await send('create', {
              name: d.get('name'),
              recipient: d.get('recipient'),
              password: d.get('password'),
              hours: d.get('hours'),
              uses: d.get('uses'),
              value,
              encrypted: fragment ? 'yes' : 'no',
            })
            link(location.origin + '/share/' + id + fragment)
            form.reset()
            await load()
          } catch (err) {
            toast.error((err as Error).message)
          } finally {
            work(false)
          }
        }}
      >
        <h2 className="text-lg font-semibold">New share</h2>
        <Input required maxLength={80} name="name" placeholder="Private label" />
        <Textarea className={field} rows={4} maxLength={30000} name="note" placeholder="Note or secret" />
        <Textarea className={field} name="links" placeholder="Links, one per line" />
        <label>
          Attachments · up to 1.5 MB
          <Input name="files" type="file" multiple />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label>
            Hours to expiry
            <Input name="hours" type="number" defaultValue="24" min="1" max="720" required />
          </label>
          <label>
            Uses
            <Input name="uses" type="number" min="1" max="100" defaultValue="1" required />
          </label>
        </div>
        <Input
          name="password"
          type="password"
          maxLength={128}
          placeholder="Optional password"
          autoComplete="new-password"
        />
        <Input name="recipient" placeholder="Verified email or @domain (optional)" />
        <label>
          <Checkbox name="encrypt" defaultChecked /> Encrypt in this browser
        </label>
        <p className="text-muted-foreground">
          Keep the full URL. Lost keys cannot be recovered. Labels and access settings stay visible to the server.
        </p>
        <Button disabled={busy}>Create share</Button>
      </form>
      <section className="grid min-w-0 grid-cols-1 gap-4">
        {url && (
          <div className="grid min-w-0 grid-cols-1 gap-2 rounded-xl border bg-card p-4">
            <Input readOnly value={url} />
            <Button onClick={() => copy(url)}>
              <Copy />
              Copy private URL
            </Button>
          </div>
        )}
        <h2 className="font-semibold">Active shares</h2>
        {!items.length && <p>No active shares.</p>}
        {items.map((i) => (
          <div key={i.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-card p-4">
            <div className="min-w-0">
              <strong className="break-all">{i.name}</strong>
              <p>
                {i.encrypted ? 'Encrypted · ' : ''}
                {i.remaining} left · {new Date(i.expires).toLocaleString()}
              </p>
            </div>
            <Button
              variant="outline"
              onClick={async () => {
                if (await decide('Revoke access', true, 'Revoke access immediately?')) {
                  await send('revoke', { id: i.id })
                  link('')
                  await load()
                }
              }}
            >
              Revoke
            </Button>
          </div>
        ))}
      </section>
    </div>
  )
}
