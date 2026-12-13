import { useState } from 'react'
import { qrColors } from '~/lib/qr-colors'
import { Download } from 'lucide-react'
import { Button } from '~/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '~/components/ui/dialog'

export function LinkQrDialog({ code, onClose }: { code: string | null; onClose: () => void }) {
  const [color, setColor] = useState('Ink')
  const src = `/api/qr/${code}?color=${color}`
  return (
    <Dialog open={Boolean(code)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-xs">
        <DialogHeader>
          <DialogTitle className="truncate font-mono">/{code}</DialogTitle>
          <DialogDescription>Scan to open this short link.</DialogDescription>
        </DialogHeader>
        {code && (
          <div className="grid justify-items-center gap-4">
            <div className="rounded-xl border bg-white p-3 shadow-sm">
              <img src={src} alt={`QR code for /${code}`} width={224} height={224} />
            </div>
            <div role="group" aria-label="QR color" className="flex gap-2">
              {Object.entries(qrColors).map(([name, value]) => (
                <button
                  key={name}
                  title={name}
                  aria-label={name}
                  aria-pressed={name === color}
                  className="size-10 cursor-pointer rounded-full border-4 border-background aria-pressed:ring-2 aria-pressed:ring-primary"
                  style={{ backgroundColor: value }}
                  onClick={() => setColor(name)}
                />
              ))}
            </div>
            <Button variant="outline" className="w-full" asChild>
              <a href={src} download={`${code}.png`}>
                <Download /> Download PNG
              </a>
            </Button>
            <a
              className="text-sm font-medium text-primary"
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
