import { Fragment, useEffect, useState } from 'react'
import { useRouter } from '@tanstack/react-router'
import { Command, Plus, Search, Settings, Upload } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { SafeLink } from '~/lib/links'
import { Button } from './ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from './ui/dialog'
import { Input } from './ui/input'

export function LinkCommands({
  links,
  onNew,
  onOpen,
  onImport,
}: {
  links: SafeLink[]
  onNew?: () => void
  onOpen: (link: SafeLink) => void
  onImport: () => void
}) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [index, setIndex] = useState(0)
  const [mac, setMac] = useState(false)
  useEffect(() => setMac(/Mac|iPhone|iPad/.test(navigator.platform)), [])
  const router = useRouter()
  function search() {
    document.getElementById('link-search')?.focus()
  }
  function show() {
    setQuery('')
    setIndex(0)
    setOpen(true)
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        e.defaultPrevented ||
        e.isComposing ||
        e.repeat ||
        e.altKey ||
        document.querySelector('[role=dialog],[role=menu]')
      )
        return
      if (e.metaKey || e.ctrlKey) {
        if (e.key.toLowerCase() === 'k') {
          e.preventDefault()
          show()
        }
        return
      }
      if ((e.target as HTMLElement).closest('input,textarea,select,[contenteditable]')) return
      if (e.key === '/') {
        e.preventDefault()
        search()
      }
      if (e.key === 'n' && onNew) {
        e.preventDefault()
        onNew()
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [onNew])

  const q = query.trim().toLowerCase()
  type Item = { kind: 'action' | 'link'; id: string; label: string; detail?: string; key: string; icon?: LucideIcon; run: () => void }
  const actions: Item[] = [
    ...(onNew
      ? [
          { kind: 'action' as const, id: 'new', label: 'New link', key: 'N', icon: Plus, run: onNew },
          { kind: 'action' as const, id: 'import', label: 'Import links', key: '', icon: Upload, run: onImport },
          { kind: 'action' as const, id: 'settings', label: 'Account settings', key: '', icon: Settings, run: () => router.navigate({ to: '/dashboard/settings' }) },
        ]
      : []),
    { kind: 'action', id: 'search', label: 'Search links', key: '/', icon: Search, run: search },
  ]
  const items: Item[] = open
    ? [
        ...actions.filter((a) => a.label.toLowerCase().includes(q)),
        ...links
          .filter((l) =>
            [l.code, '/' + l.code, l.title, l.url, ...l.tags].some((field) => field?.toLowerCase().includes(q))
          )
          .slice(0, 7)
          .map((l): Item => ({ kind: 'link', id: l.code, label: '/' + l.code, detail: l.title || l.url, key: '', run: () => onOpen(l) })),
      ].slice(0, 10)
    : []
  function run(i: number) {
    const item = items[i]
    if (item) {
      setOpen(false)
      requestAnimationFrame(item.run)
    }
  }
  return (
    <>
      <Button
        variant="ghost"
        aria-label="Commands"
        title="Commands (Ctrl or ⌘ K)"
        onClick={show}
        className="hidden text-muted-foreground px-3 md:inline-flex"
      >
        Commands{' '}
        <kbd className="inline-flex items-center gap-0.5 rounded border bg-card px-1.5 py-0.5 text-xs text-muted-foreground">
          {mac ? <Command className="size-3!" /> : 'Ctrl '}K
        </kbd>
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="gap-3">
          <DialogTitle>Commands</DialogTitle>
          <DialogDescription className="sr-only">Find a link or action. Use arrow keys and Enter.</DialogDescription>
          <Input
            autoFocus
            placeholder="Search links and actions"
            role="combobox"
            aria-label="Search links and actions"
            aria-controls="commands"
            aria-expanded
            aria-activedescendant={items[index] ? 'command-' + index : undefined}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setIndex(0)
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') run(index)
              if (items.length && ['ArrowDown', 'ArrowUp'].includes(e.key)) {
                e.preventDefault()
                const next = (index + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length
                setIndex(next)
                document.getElementById('command-' + next)?.scrollIntoView({ block: 'nearest' })
              }
            }}
          />
          <div id="commands" role="listbox" aria-label="Results" className="grid min-w-0 grid-cols-1">
            {items.map((item, i) => (
              <Fragment key={item.kind + item.id}>
                {(i === 0 || items[i - 1].kind !== item.kind) && (
                  <p role="presentation" className="px-3 pb-1 pt-3 text-xs font-medium text-muted-foreground first:pt-0">
                    {item.kind === 'action' ? 'Actions' : 'Links'}
                  </p>
                )}
                <button
                  id={'command-' + i}
                  role="option"
                  tabIndex={-1}
                  aria-selected={i === index}
                  onClick={() => run(i)}
                  onPointerMove={() => setIndex(i)}
                  className="flex min-w-0 cursor-pointer items-center gap-3 rounded-md px-3 py-2.5 text-left text-sm aria-selected:bg-accent"
                >
                  {item.icon && <item.icon aria-hidden className="size-4 shrink-0 text-muted-foreground" />}
                  {item.kind === 'link' ? (
                    <span className="flex min-w-0 items-baseline gap-2">
                      <span className="shrink-0 font-mono font-medium text-primary">{item.label}</span>
                      <span className="truncate text-muted-foreground">{item.detail}</span>
                    </span>
                  ) : (
                    <span className="truncate">{item.label}</span>
                  )}
                  {item.key && <kbd className="ml-auto rounded border bg-card px-1.5 text-xs text-muted-foreground">{item.key}</kbd>}
                </button>
              </Fragment>
            ))}
          </div>
          {!items.length && <p className="text-sm text-muted-foreground">No matches. Try a short code or title.</p>}
        </DialogContent>
      </Dialog>
    </>
  )
}
