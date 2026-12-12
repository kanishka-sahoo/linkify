import { useCallback, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Button } from './ui/button'
import { Input } from './ui/input'
import { Label } from './ui/label'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from './ui/dialog'

type Ask = {
  title: ReactNode
  description?: ReactNode
  /** Button label; name the action ("Delete key"), never "OK". */
  action: string
  destructive?: boolean
  /** Ask for a value too, e.g. a password or a name. */
  field?: { label: string; type?: 'text' | 'password'; placeholder?: string; required?: boolean; autoComplete?: string }
}

/**
 * In-app replacement for window.confirm/prompt. `ask()` resolves to the typed
 * value (or '' with no field) when confirmed, and null when cancelled.
 */
export function useConfirm() {
  const [request, setRequest] = useState<Ask | null>(null)
  const [value, setValue] = useState('')
  const settle = useRef<(result: string | null) => void>(() => {})

  const ask = useCallback((next: Ask) => {
    setValue('')
    setRequest(next)
    return new Promise<string | null>((resolve) => { settle.current = resolve })
  }, [])

  function close(result: string | null) {
    settle.current(result)
    setRequest(null)
  }

  const field = request?.field
  const dialog = (
    <Dialog open={Boolean(request)} onOpenChange={(open) => { if (!open) close(null) }}>
      <DialogContent className="max-w-sm" hideClose>
        {request && (
          <form className="grid gap-5" onSubmit={(e) => { e.preventDefault(); close(value) }}>
            <DialogHeader>
              <DialogTitle className="wrap-anywhere">{request.title}</DialogTitle>
              {request.description && <DialogDescription>{request.description}</DialogDescription>}
            </DialogHeader>
            {field && (
              <div className="grid gap-2">
                <Label htmlFor="confirm-field">{field.label}</Label>
                <Input
                  id="confirm-field"
                  type={field.type ?? 'text'}
                  placeholder={field.placeholder}
                  autoComplete={field.autoComplete ?? 'off'}
                  required={field.required}
                  maxLength={128}
                  value={value}
                  onChange={(e) => setValue(e.target.value)}
                  autoFocus
                />
              </div>
            )}
            <DialogFooter>
              <Button type="button" variant="outline" className="max-sm:h-11" onClick={() => close(null)} autoFocus={!field}>Cancel</Button>
              <Button type="submit" className="max-sm:h-11" variant={request.destructive ? 'destructive' : 'default'}>{request.action}</Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
  return [ask, dialog] as const
}
