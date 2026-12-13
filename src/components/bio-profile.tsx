import { useState } from 'react'
import { ArrowUpRight, Globe, Music2, Play, ShoppingBag, Mail, Camera, Code2 } from 'lucide-react'
import { themes, type Bio } from '~/lib/bio'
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
export function BioProfile({ profile: p, preview = false }: { profile: Bio; preview?: boolean }) {
  const [broken, setBroken] = useState('')
  const [paper, ink, accent, wave, card] = themes[p.theme]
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
          {p.avatar !== broken && p.avatar.startsWith('https://') ? (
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
          {p.links.map(({ url, label }, i) => {
            const Icon = icon(url)
            return (
              <a
                key={i}
                href={preview ? undefined : url}
                rel="noopener noreferrer ugc"
                className="flex min-h-15 items-center justify-between gap-3 rounded-2xl px-5 py-4 font-semibold shadow-sm transition-transform hover:-translate-y-0.5 focus-visible:outline-2"
                style={{ background: card }}
              >
                <Icon size={20} color={accent} className="shrink-0" />
                <span className="[overflow-wrap:anywhere]">{label || 'Link title'}</span>
                <ArrowUpRight size={19} className="shrink-0 opacity-60" />
              </a>
            )
          })}
        </div>
        <div className="mt-10 flex items-center gap-1.5 text-sm font-semibold">
          <BrandMark className="size-5" />
          Linkify
        </div>
      </div>
    </div>
  )
}
