import { InputGroup, InputGroupAddon, InputGroupInput } from './ui/input-group'
import { Spinner } from './ui/spinner'
import { useEffect, useRef, useState } from 'react'
import { Check, Link2, Plus, QrCode, SlidersHorizontal, X } from 'lucide-react'
import { toast } from 'sonner'
import { createLink, type SafeLink } from '~/lib/links'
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
  const style = 'quick-link flex flex-wrap items-center gap-2 rounded-xl border bg-card p-2 sm:px-3 sm:py-2.5'
  if (result)
    return (
      <div key={result.id} className={style + ' shortened border-emerald-500/30'}>
        <span
          aria-hidden
          className="hidden size-9 shrink-0 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 sm:flex dark:text-emerald-400"
        >
          <Check className="size-4" />
        </span>
        <div role="status" className="min-w-0 flex-1">
          <div
            className="flex font-mono text-sm font-semibold text-foreground sm:text-base"
            title={`${host}/${result.code}`}
          >
            <span className="truncate text-muted-foreground font-normal">{host}</span>
            <span className="max-w-full truncate shrink-0">/{result.code}</span>
          </div>
          <div className="truncate text-xs text-muted-foreground">{result.url}</div>
        </div>
        <div className="max-sm:hidden">
          <StatusBadge state={linkState(result)} />
        </div>
        <div className="flex w-full flex-wrap items-center gap-1.5 sm:w-auto max-sm:[&_button]:min-w-0 max-sm:[&_button]:px-2">
          <CopyLink primary code={result.code} />
          <Button variant="outline" size="sm" onClick={() => onQr(result.code)}>
            <QrCode data-icon="inline-start" />
            <span className="max-sm:sr-only">QR code</span>
          </Button>
          <ShareLink code={result.code} />
          <Button
            variant="ghost"
            size="icon-sm"
            className="max-sm:ml-auto text-muted-foreground"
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
      <InputGroup className="h-9 min-w-0 flex-1 border-0 shadow-none">
        <InputGroupAddon className="max-sm:hidden pl-1">
          <Link2 aria-hidden className="size-4 text-muted-foreground" />
        </InputGroupAddon>
        <InputGroupInput
          id="quick-url"
          className="h-9 min-w-0 flex-1 px-2 text-sm outline-none placeholder:text-muted-foreground"
          type="url"
          required
          maxLength={2048}
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          disabled={busy}
          placeholder="Paste a long URL to shorten…"
          aria-label="Long URL"
        />
      </InputGroup>
      <Button
        variant="ghost"
        size="sm"
        type="button"
        disabled={busy}
        onClick={onOptions}
        aria-label="Link options"
        className="text-muted-foreground"
      >
        <SlidersHorizontal data-icon="inline-start" />
        <span className="hidden sm:inline">Options</span>
      </Button>
      <Button size="sm" className="h-9 px-4" disabled={busy}>
        {busy && <Spinner data-icon="inline-start" />}
        Shorten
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
      { rootMargin: '-96px 0px 0px' },
    )
    observer.observe(marker.current!)
    return () => observer.disconnect()
  }, [])
  return (
    <div ref={marker} className="absolute bottom-0 h-px md:hidden">
      {visible && (
        <Button
          className="motion-safe:animate-rise-in fixed right-4 bottom-[calc(1rem+env(safe-area-inset-bottom))] z-30 h-11 rounded-full px-5 shadow-lg"
          onClick={onNew}
        >
          <Plus data-icon="inline-start" />
          New link
        </Button>
      )}
    </div>
  )
}
