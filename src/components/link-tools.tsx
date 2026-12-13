import { useRouteContext } from '@tanstack/react-router'
import { useEffect, useRef, useState } from 'react'
import { Check, Copy, Pencil, Share2, X } from 'lucide-react'
import { toast } from 'sonner'
import { editLinkField, type SafeLink } from '~/lib/links'
import { cn } from '~/lib/utils'
import { Button } from './ui/button'
import { Input } from './ui/input'
import github from 'simple-icons/icons/github.svg'
import youtube from 'simple-icons/icons/youtube.svg'
import google from 'simple-icons/icons/google.svg'
import notion from 'simple-icons/icons/notion.svg'
import figma from 'simple-icons/icons/figma.svg'
import instagram from 'simple-icons/icons/instagram.svg'
import reddit from 'simple-icons/icons/reddit.svg'
import x from 'simple-icons/icons/x.svg'
import spotify from 'simple-icons/icons/spotify.svg'
import vercel from 'simple-icons/icons/vercel.svg'
import discord from 'simple-icons/icons/discord.svg'
import substack from 'simple-icons/icons/substack.svg'

// Local assets only. Private destinations must never be sent to a favicon service.
const icons = new Map(
  Object.entries({
    'github.com': github,
    'youtube.com': youtube,
    'youtu.be': youtube,
    'google.com': google,
    'notion.so': notion,
    'notion.site': notion,
    'figma.com': figma,
    'instagram.com': instagram,
    'reddit.com': reddit,
    'x.com': x,
    'twitter.com': x,
    'spotify.com': spotify,
    'vercel.com': vercel,
    'discord.com': discord,
    'substack.com': substack,
  }),
)

export function SiteIcon({ url, small = false }: { url: string; small?: boolean }) {
  const host = url
    .replace(/^https?:\/\/(www\.)?/i, '')
    .split(/[/?#]/)[0]
    .split('@')
    .pop()!
    .toLowerCase()
  const icon = icons.get(host.split('.').slice(-2).join('.'))
  return (
    <span
      aria-hidden
      className={cn(
        'inline-grid shrink-0 place-items-center rounded-lg border font-semibold uppercase',
        small ? 'size-6 text-xs' : 'size-10 text-base',
        icon ? 'bg-muted dark:[&_img]:invert dark:[&_img]:opacity-85' : 'bg-secondary text-secondary-foreground',
      )}
    >
      {icon ? <img src={icon} width={small ? 14 : 21} alt="" /> : host.slice(0, 1)}
    </span>
  )
}

export function useShortBase() {
  const { shortBase } = useRouteContext({ from: '/dashboard' })
  return shortBase ?? (typeof window === 'undefined' ? '' : location.origin)
}

export async function copyLink(url: string) {
  try {
    await navigator.clipboard.writeText(url)
    toast.success('Short link copied')
    return true
  } catch {
    toast.error('Copy the link manually', {
      description: <span className="select-all break-all">{url}</span>,
      duration: Infinity,
    })
    return false
  }
}

export function CopyLink({
  code,
  compact = false,
  primary = false,
}: {
  code: string
  compact?: boolean
  primary?: boolean
}) {
  const base = useShortBase()
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    if (!copied) return
    const id = setTimeout(() => setCopied(false), 1800)
    return () => clearTimeout(id)
  }, [copied])
  return (
    <Button
      type="button"
      className={cn('shrink-0', compact ? 'size-10 text-muted-foreground' : 'min-w-28')}
      size={compact ? 'icon' : 'default'}
      variant={primary ? 'default' : 'ghost'}
      title="Copy short link"
      aria-label={`Copy short link /${code}`}
      onClick={async () => setCopied(await copyLink(`${base}/${code}`))}
    >
      {copied ? <Check /> : <Copy />}
      {!compact && (copied ? 'Copied' : 'Copy link')}
    </Button>
  )
}

export function ShareLink({ code }: { code: string }) {
  const base = useShortBase()
  const [available, setAvailable] = useState(false)
  useEffect(() => setAvailable(typeof navigator.share === 'function'), [])
  if (!available) return null
  return (
    <Button
      type="button"
      variant="outline"
      aria-label="Share link"
      size="icon"
      onClick={async () => {
        try {
          await navigator.share({ url: `${base}/${code}` })
        } catch (error) {
          if ((error as Error).name !== 'AbortError') toast.error('Sharing failed. Copy the link instead.')
        }
      }}
    >
      <Share2 />
    </Button>
  )
}

export function Sparkline({
  values,
  className,
  showEmpty,
}: {
  values?: number[]
  className?: string
  showEmpty?: boolean
}) {
  if (!values?.some(Boolean))
    return showEmpty ? (
      <svg
        viewBox="0 0 116 32"
        className={cn('text-muted-foreground/60', className)}
        role="img"
        aria-label="No clicks in the last 30 days"
      >
        <path d="M0 28H116" stroke="currentColor" strokeDasharray="4 4" strokeWidth="2" />
      </svg>
    ) : null
  const max = Math.max(10, ...values)
  const points = values.map((v, i) => `${i * 4},${28 - (v / max) * 25}`).join(' ')
  return (
    <svg viewBox="0 0 116 32" className={cn('text-brand-ink', className)} aria-hidden>
      <polyline points={points} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
    </svg>
  )
}

export function InlineTitle({ link, refresh }: { link: SafeLink; refresh?: () => void }) {
  const [editing, setEditing] = useState(false)
  const [saving, setSaving] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  function close() {
    setEditing(false)
    requestAnimationFrame(() => trigger.current?.focus())
  }
  if (!refresh) return link.title && <span className="truncate text-sm">{link.title}</span>
  if (!editing)
    return (
      <Button
        variant="link"
        size="content"
        ref={trigger}
        onClick={() => setEditing(true)}
        title={link.title || "Add title"}
        aria-label={`Edit title for /${link.code}`}
        className={cn(
          'flex min-w-0 max-w-full cursor-pointer items-center justify-start gap-1 text-sm hover:text-primary md:flex-1',
          !link.title &&
            'max-md:hidden text-muted-foreground md:opacity-0 md:group-hover:opacity-100 focus-visible:opacity-100',
        )}
      >
        <span className="truncate">{link.title || 'Add title'}</span>
        <Pencil className="size-3 shrink-0 opacity-0 hover:opacity-70 group-focus-within:opacity-70" />
      </Button>
    )
  return (
    <form
      className="flex min-w-0 max-w-full items-center"
      onKeyDown={(e) => {
        if (e.key === 'Escape') close()
      }}
      onSubmit={async (e) => {
        e.preventDefault()
        const title = String(new FormData(e.currentTarget).get('title'))
        setSaving(true)
        try {
          await editLinkField({ data: { id: link.id, title } })
          refresh()
          close()
        } catch (error) {
          toast.error((error as Error).message)
        } finally {
          setSaving(false)
        }
      }}
    >
      <Input
        autoFocus
        name="title"
        defaultValue={link.title ?? ''}
        maxLength={200}
        aria-label="Title"
        className="min-w-0"
      />
      <Button size="icon" variant="ghost" aria-label="Save title" disabled={saving}>
        <Check />
      </Button>
      <Button size="icon" variant="ghost" aria-label="Cancel" type="button" onClick={close}>
        <X />
      </Button>
    </form>
  )
}
