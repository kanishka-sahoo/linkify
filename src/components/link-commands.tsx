import { Kbd } from '~/components/ui/kbd'
import { useEffect, useState } from 'react'
import { useRouteContext, useRouter } from '@tanstack/react-router'
import { Command as CommandIcon, Plus, Search, Settings, Upload, LayoutGrid, Shield, QrCode } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { SafeLink } from '~/lib/links'
import { Button } from './ui/button'
import {
  Command,
  CommandDialog,
  CommandInput,
  CommandGroup,
  CommandItem,
  CommandList,
  CommandEmpty,
  CommandShortcut,
} from './ui/command'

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
  const [mac, setMac] = useState(false)
  useEffect(() => setMac(/Mac|iPhone|iPad/.test(navigator.platform)), [])
  const router = useRouter()
  const { user } = useRouteContext({ from: '/dashboard' })
  function search() {
    document.getElementById('link-search')?.focus()
  }
  function show() {
    setQuery('')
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
  type Item = {
    kind: 'action' | 'link'
    id: string
    label: string
    detail?: string
    key: string
    icon?: LucideIcon
    run: () => void
  }
  const actions: Item[] = [
    ...(onNew
      ? [
          { kind: 'action' as const, id: 'new', label: 'New link', key: 'N', icon: Plus, run: onNew },
          { kind: 'action' as const, id: 'import', label: 'Import links', key: '', icon: Upload, run: onImport },
          {
            kind: 'action' as const,
            id: 'settings',
            label: 'Account settings',
            key: '',
            icon: Settings,
            run: () => router.navigate({ to: '/dashboard/settings' }),
          },
        ]
      : []),
    ...(links.length
      ? [{ kind: 'action' as const, id: 'search', label: 'Search links', key: '/', icon: Search, run: search }]
      : []),
    ...(onNew
      ? [
          {
            kind: 'action' as const,
            id: 'tools',
            label: 'Browse tools',
            key: '',
            icon: LayoutGrid,
            run: () => router.navigate({ href: '/dashboard/tools?org=' }),
          },
          {
            kind: 'action' as const,
            id: 'qr',
            label: 'QR Studio',
            key: '',
            icon: QrCode,
            run: () => router.navigate({ href: '/dashboard/workspaces?org=&studio=' }),
          },
        ]
      : []),
    ...(user.role === 'admin'
      ? [
          {
            kind: 'action' as const,
            id: 'admin',
            label: 'Administration',
            key: '',
            icon: Shield,
            run: () => router.navigate({ to: '/dashboard/users' }),
          },
        ]
      : []),
  ]
  const items: Item[] = open
    ? [
        ...actions.filter((a) => a.label.toLowerCase().includes(q)),
        ...links
          .filter((l) =>
            [l.code, '/' + l.code, l.title, l.url, ...l.tags].some((field) => field?.toLowerCase().includes(q)),
          )
          .slice(0, 7)
          .map((l): Item => ({
            kind: 'link',
            id: l.code,
            label: '/' + l.code,
            detail: l.title || l.url,
            key: '',
            run: () => onOpen(l),
          })),
      ]
    : []
  return (
    <>
      <Button
        variant="outline"
        size="sm"
        aria-label="Commands"
        title="Commands (Ctrl or ⌘ K)"
        onClick={show}
        className="hidden h-9 gap-2 px-3 text-muted-foreground md:inline-flex"
      >
        <Search className="size-3.5" aria-hidden />
        <span>Commands</span>
        <Kbd className="inline-flex items-center gap-0.5 rounded border bg-muted/60 px-1.5 py-0.5 text-[11px] text-muted-foreground">
          {mac ? <CommandIcon className="size-2.5!" /> : 'Ctrl '}K
        </Kbd>
      </Button>
      <CommandDialog
        open={open}
        onOpenChange={setOpen}
        title="Commands"
        description="Find a link or action. Use arrow keys and Enter."
      >
        <Command shouldFilter={false} loop>
          <CommandInput value={query} onValueChange={setQuery} placeholder="Search links and actions" />
          <CommandList>
            <CommandEmpty>No matches. Try a short code or title.</CommandEmpty>
            {(['action', 'link'] as const).map((kind) => {
              const group = items.filter((item) => item.kind === kind)
              if (!group.length) return null
              return (
                <CommandGroup
                  key={kind}
                  heading={kind === 'action' ? 'Actions' : links.length > 7 ? 'Links · first 7 matches' : 'Links'}
                >
                  {group.map((item) => (
                    <CommandItem
                      key={item.id}
                      value={item.kind + ':' + item.id}
                      onSelect={() => {
                        setOpen(false)
                        requestAnimationFrame(item.run)
                      }}
                    >
                      {item.icon && <item.icon aria-hidden />}
                      <span className={item.kind === 'link' ? 'font-mono font-medium' : 'truncate'}>{item.label}</span>
                      {item.detail && <span className="truncate text-muted-foreground">{item.detail}</span>}
                      {item.key && (
                        <CommandShortcut>
                          <Kbd>{item.key}</Kbd>
                        </CommandShortcut>
                      )}
                    </CommandItem>
                  ))}
                </CommandGroup>
              )
            })}
          </CommandList>
          <div
            className="flex flex-wrap items-center justify-end gap-2 border-t px-3 py-2 text-xs text-muted-foreground"
            aria-hidden
          >
            <Kbd>↑</Kbd>
            <Kbd>↓</Kbd> Navigate <Kbd>Enter</Kbd> Open <Kbd>Esc</Kbd> Close
          </div>
        </Command>
      </CommandDialog>
    </>
  )
}
