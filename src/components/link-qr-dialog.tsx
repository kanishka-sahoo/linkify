import { Skeleton } from './ui/skeleton'
import { ToggleGroup, ToggleGroupItem } from './ui/toggle-group'
import { Check } from 'lucide-react'
import { useEffect, useState } from 'react'
import { qrColors } from '~/lib/qr-colors'
import { Download } from 'lucide-react'
import { Button } from '~/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '~/components/ui/dialog'

export function LinkQrDialog({ code, onClose }: { code: string | null; onClose: () => void }) {
  const [color, setColor] = useState('Ink')
  const src = `/api/qr/${code}?color=${color}`
  const [image, setImage] = useState<{ src: string; url?: string }>()
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    if (!code) {
      setImage(undefined)
      return
    }
    const controller = new AbortController()
    let url: string | undefined
    fetch(src, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok || !response.headers.get('content-type')?.startsWith('image/png')) throw Error()
        const blob = await response.blob()
        if (!controller.signal.aborted) {
          url = URL.createObjectURL(blob)
          setImage({ src, url })
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setImage({ src })
      })
    return () => {
      controller.abort()
      if (url) URL.revokeObjectURL(url)
    }
  }, [code, src, retry])
  const ready = image?.src === src ? image : undefined
  return (
    <Dialog open={Boolean(code)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-xs">
        <DialogHeader>
          <DialogTitle className="truncate font-mono">/{code}</DialogTitle>
          <DialogDescription>Scan to open this short link.</DialogDescription>
        </DialogHeader>
        {code && (
          <div className="grid justify-items-center gap-4">
            <div className="grid aspect-square w-full max-w-64 place-items-center rounded-xl border bg-white p-3 shadow-sm">
              {!ready ? (
                <Skeleton className="size-full" />
              ) : ready.url ? (
                <img
                  key={color}
                  className="motion-safe:animate-fade-in"
                  src={ready.url}
                  alt={`QR code for /${code}`}
                  width={224}
                  height={224}
                />
              ) : (
                <Button
                  onClick={() => {
                    setImage(undefined)
                    setRetry((v) => v + 1)
                  }}
                >
                  Retry QR preview
                </Button>
              )}
            </div>
            <span className="text-sm text-muted-foreground" aria-live="polite">
              QR color · {color}
            </span>
            <ToggleGroup type="single" value={color} onValueChange={(v) => v && setColor(v)} aria-label="QR color">
              {Object.entries(qrColors).map(([name, value]) => (
                <ToggleGroupItem
                  value={name}
                  key={name}
                  title={name}
                  aria-label={name}

                  className="size-10 cursor-pointer rounded-full border-4 border-background data-[state=on]:ring-2 data-[state=on]:ring-primary"
                  style={{ backgroundColor: value }}
                >
                  {color === name && <Check className="text-white" />}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
            {ready?.url && (
              <div className="flex w-full gap-2">
                <Button className="flex-1" asChild>
                  <a href={ready.url} download={`${code}.png`}>
                    <Download /> Download PNG
                  </a>
                </Button>
                <Button variant="outline" asChild>
                  <a
                    href={src + '&format=svg'}
                    download={`${code}.svg`}
                    aria-label="Download SVG"
                    title="Download SVG for print"
                  >
                    <Download /> SVG
                  </a>
                </Button>
              </div>
            )}
            <a
              className="text-sm font-medium text-brand-ink underline underline-offset-4"
              href={'/dashboard/workspaces?studio=' + encodeURIComponent(code)}
            >
              Customize in QR Studio
            </a>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
