import { useEffect, useRef, useState } from 'react'
import { LoaderCircle, Plus, QrCode, SlidersHorizontal, X } from 'lucide-react'
import { toast } from 'sonner'
import { createLink, type SafeLink } from '~/lib/links'
import { BrandMark } from './auth-shell'
import { CopyLink, ShareLink, useShortBase } from './link-tools'
import { Button } from './ui/button'
import { StatusBadge, linkState } from './link-status'

export function QuickLink({
  url,
  setUrl,
  result,
  setResult,
  onOptions,
  onQr,
  refresh,
}: {
  url: string
  setUrl: (url: string) => void
  result?: SafeLink
  setResult: (link?: SafeLink) => void
  onOptions: () => void
  onQr: (code: string) => void
  refresh: () => void
}) {
  const host = useShortBase().replace(/^https?:\/\//, '')
  const [busy, setBusy] = useState(false)
  const style =
    'flex flex-wrap items-center gap-2 rounded-2xl border border-primary/25 bg-card p-3 shadow-[0_3px_12px_-5px_rgb(48_76_204_/_0.18)] dark:shadow-none focus-within:ring-2 focus-within:ring-primary'
  if (result)
    return (
      <div key={result.id} className={style + ' shortened'}>
        <BrandMark className="size-10 max-sm:hidden" />
        <div role="status" className="min-w-0 flex-1">
          <div
            className="flex font-mono text-sm font-semibold text-primary sm:text-base"
            title={`${host}/${result.code}`}
          >
            <span className="truncate">{host}</span>
            <span className="max-w-full truncate shrink-0">/{result.code}</span>
          </div>
          <div className="truncate text-xs text-muted-foreground">{result.url}</div>
        </div>
        <div className="max-sm:hidden">
          <StatusBadge state={linkState(result)} />
        </div>
        <div className="flex w-full flex-wrap gap-2 sm:w-auto max-sm:[&_button]:min-w-0 max-sm:[&_button]:px-2">
          <CopyLink primary code={result.code} />
          <Button variant="outline" onClick={() => onQr(result.code)}>
            <QrCode />
            <span className="max-sm:sr-only">QR code</span>
          </Button>
          <ShareLink code={result.code} />
          <Button
            variant="ghost"
            size="icon"
            className="max-sm:ml-auto"
            aria-label="Shorten another URL"
            onClick={() => {
              setResult()
              requestAnimationFrame(() => document.getElementById('quick-url')?.focus())
            }}
          >
            <X />
          </Button>
        </div>
      </div>
    )
  return (
    <form
      className={style}
      onSubmit={async (e) => {
        e.preventDefault()
        if (busy) return
        setBusy(true)
        try {
          const saved = await createLink({ data: { url: url.trim() } })
          setResult(saved)
          setUrl('')
          refresh()
        } catch (error) {
          toast.error((error as Error).message)
        } finally {
          setBusy(false)
        }
      }}
    >
      <svg
        viewBox="0 0 56 32"
        aria-hidden
        className="ml-1 hidden h-6 w-10 text-primary sm:block"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M6 6h32a5 5 0 0 1 0 10H15a5 5 0 0 0 0 10h36m-4-4 4 4-4 4" />
        <circle cx="5" cy="6" r="3" fill="var(--card)" />
      </svg>
      <input
        id="quick-url"
        className="h-10 min-w-0 flex-1 px-2 text-base outline-none placeholder:text-muted-foreground"
        type="url"
        required
        maxLength={2048}
        value={url}
        onChange={(e) => setUrl(e.target.value)}
        disabled={busy}
        placeholder="Paste URL"
        aria-label="Long URL"
      />
      <Button
        variant="ghost"
        type="button"
        disabled={busy}
        onClick={onOptions}
        aria-label="Link options"
        className="h-10 px-2 text-muted-foreground"
      >
        <SlidersHorizontal />
        <span className="hidden sm:inline">Options</span>
      </Button>
      <Button className="h-10 px-3 sm:px-6" disabled={busy}>
        {busy && <LoaderCircle className="motion-safe:animate-spin" />}Shorten
      </Button>
    </form>
  )
}

export function FloatingNewLink({ onNew }: { onNew: () => void }) {
  const marker = useRef<HTMLDivElement>(null)
  const [visible, setVisible] = useState(false)
  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => {
        setVisible(!entry.isIntersecting && entry.boundingClientRect.top < 100)
      },
      { rootMargin: '-96px 0px 0px' }
    )
    observer.observe(marker.current!)
    return () => observer.disconnect()
  }, [])
  return (
    <div ref={marker} className="absolute bottom-0 h-px md:hidden">
      {visible && (
        <Button
          className="fixed right-4 bottom-[calc(1rem+env(safe-area-inset-bottom))] z-30 h-12 rounded-full px-5 shadow-lg"
          onClick={onNew}
        >
          <Plus />
          New link
        </Button>
      )}
    </div>
  )
}
