import { Button } from './ui/button'
import { Input } from '~/components/ui/input'
import { Checkbox } from '~/components/ui/checkbox'
import { Textarea } from '~/components/ui/textarea'
import { useState, useEffect } from 'react'
import { ArrowUpRight, Globe, Music2, Play, ShoppingBag, Mail, Camera, Code2 } from 'lucide-react'
import { themes, embed, type Block, type Bio } from '~/lib/bio'
import { BrandMark } from './auth-shell'

function icon(url: string) {
  let host = ''
  try {
    host = new URL(url).hostname.replace(/^www\./, '')
  } catch {}
  switch (host) {
    case 'youtube.com':
    case 'youtu.be':
    case 'vimeo.com':
      return Play
    case 'github.com':
      return Code2
    case 'instagram.com':
    case 'unsplash.com':
      return Camera
    case 'open.spotify.com':
    case 'music.apple.com':
    case 'soundcloud.com':
      return Music2
    case 'substack.com':
    case 'buttondown.com':
      return Mail
    case 'etsy.com':
    case 'shopify.com':
      return ShoppingBag
    default:
      return Globe
  }
}
export function BioProfile({
  profile: p,
  handle,
  preview = false,
}: {
  profile: Bio
  handle?: string
  preview?: boolean
}) {
  const [loadAvatar, showAvatar] = useState(false)
  const [broken, setBroken] = useState('')
  const [paper, ink, accent, wave, card] = p.colors ?? themes[p.theme]
  const track = (kind: string) => {
    if (handle && p.measure) void send(handle, { kind }).catch(() => {})
  }
  useEffect(() => {
    track('view')
  }, [handle])
  return (
    <div style={{ background: paper, color: ink }} className={preview ? 'min-h-[32rem]' : 'min-h-dvh'}>
      <div className="relative h-36 overflow-hidden" style={{ background: wave }}>
        <svg className="absolute inset-0 h-full w-full" viewBox="0 0 480 144" preserveAspectRatio="none" aria-hidden>
          <path fill={accent} d="M0 15 Q80 -13 180 38 T370 39 T560 15 V144 H0Z" />
          <path fill={ink} opacity=".35" d="M0 65 Q80 17 200 74 T420 64 T540 65 V144 H0Z" />
          <path fill={paper} d="M0 88 Q80 145 200 108 T420 98 T530 85 V144 H0Z" />
        </svg>
      </div>
      <div className="relative mx-auto -mt-24 flex max-w-[31rem] flex-col items-center px-5 pb-10 text-center">
        <div
          className="grid size-28 place-items-center overflow-hidden rounded-full border-[5px] text-4xl font-semibold tracking-tight"
          style={{ borderColor: paper, background: card, color: accent }}
        >
          {p.avatar !== broken && p.avatar.startsWith('https://') && !preview && !loadAvatar ? (
            <Button variant="ghost" onClick={() => showAvatar(true)}>
              Load photo
            </Button>
          ) : p.avatar !== broken && p.avatar.startsWith('https://') ? (
            <img
              onError={() => setBroken(p.avatar)}
              src={p.avatar}
              referrerPolicy="no-referrer"
              alt=""
              className="size-full object-cover"
            />
          ) : (
            p.name
              .trim()
              .split(/\s+/)
              .slice(0, 2)
              .map((x) => Array.from(x)[0])
              .join('')
              .toUpperCase() || '✳'
          )}
        </div>
        <h1 className="mt-4 max-w-full text-[1.75rem] font-bold leading-tight tracking-tight [overflow-wrap:anywhere]">
          {p.name || 'Your name'}
        </h1>
        <p className="mt-2 max-w-full whitespace-pre-line text-pretty leading-6 opacity-80 [overflow-wrap:anywhere]">
          {p.about}
        </p>
        <div className="mt-7 grid w-full grid-cols-1 gap-3">
          {p.links.map((b, i) => {
            const { url, label, type } = b
            if (type === 'Heading')
              return (
                <h2 className="mt-3 break-words text-xl font-bold" key={i}>
                  {label}
                </h2>
              )
            if (type === 'Text')
              return (
                <p className="break-words" key={i}>
                  {label}
                </p>
              )
            if (type === 'Image') return <Picture key={i} block={b} preview={preview} />
            if (type === 'YouTube' || type === 'Spotify') return <Media key={i} block={b} />
            if (type === 'Contact' || type === 'Newsletter') return <Signup key={i} block={b} handle={handle} />

            const Icon = icon(url)
            return (
              <a
                key={i}
                href={preview ? undefined : url}
                onClick={() => track('click-' + (i + 1))}
                rel="noopener noreferrer ugc"
                className="group flex min-h-15 items-center justify-between gap-3 rounded-2xl px-5 py-4 font-semibold shadow-sm transition-transform motion-safe:hover:-translate-y-0.5 focus-visible:outline-2"
                style={{ background: card }}
              >
                <Icon size={20} color={accent} className="shrink-0" />
                <span className="[overflow-wrap:anywhere]">{label || 'Link title'}</span>
                <ArrowUpRight
                  size={19}
                  className="shrink-0 opacity-60 transition-transform motion-safe:group-hover:translate-x-0.5"
                />
              </a>
            )
          })}
        </div>
        {!p.hideBrand && (
          <div className="mt-10 flex items-center gap-1.5 text-sm font-semibold">
            <BrandMark className="size-5" />
            Linkify
          </div>
        )}
      </div>
    </div>
  )
}

function Media({ block: b }: { block: Block }) {
  const [load, set] = useState(false)
  let src = ''
  try {
    src = embed(b)
  } catch {}
  return load && src ? (
    <iframe
      className="aspect-video w-full rounded-xl"
      src={src}
      title={b.label}
      allowFullScreen
      referrerPolicy="no-referrer"
    />
  ) : (
    <Button variant="outline" className="h-auto whitespace-normal p-4" onClick={() => set(true)}>
      Load {b.type} · {b.label}
    </Button>
  )
}
function send(handle: string, data: Record<string, string>) {
  return fetch('/api/page', {
    method: 'POST',
    keepalive: true,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ handle, ...data }),
  })
}
function Signup({ block: b, handle }: { block: Block; handle?: string }) {
  const [status, set] = useState('')
  return (
    <form
      className="grid min-w-0 gap-2 rounded-xl border p-4"
      onSubmit={async (e) => {
        e.preventDefault()
        if (!handle) return
        const data = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>
        const res = await send(handle, { ...data, kind: b.type! }).catch(() => null)
        set(res?.ok ? 'Thanks for getting in touch.' : 'Could not send. Please try again.')
      }}
    >
      <strong>{b.label}</strong>
      <Input className="min-w-0 rounded-lg border p-2" type="email" placeholder="Email" name="email" required />
      {b.type === 'Contact' && (
        <Textarea placeholder="Message" name="message" maxLength={1500} required className="rounded-lg border p-2" />
      )}
      <label>
        <Checkbox required name="consent" />{' '}
        {b.type === 'Contact' ? 'I agree to be contacted.' : 'Send me email updates.'}
      </label>
      <Button disabled={!handle || status.startsWith('Thanks')}>Send</Button>
      <span role="status">{status}</span>
    </form>
  )
}

function Picture({ block, preview }: { block: Block; preview: boolean }) {
  const [show, set] = useState(preview)
  return show ? (
    <img
      className="w-full rounded-xl"
      loading="lazy"
      referrerPolicy="no-referrer"
      src={block.url || undefined}
      alt={block.label}
    />
  ) : (
    <Button variant="outline" className="h-auto whitespace-normal p-4" onClick={() => set(true)}>
      Load image · {block.label}
    </Button>
  )
}
