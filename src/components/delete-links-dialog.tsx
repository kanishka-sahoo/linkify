import {LinkImpact} from './link-impact'
import { useState } from 'react'
import { Button } from './ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from './ui/dialog'

export function DeleteLinksDialog({ ids,target, count = 1, onClose, onDelete }: {
  ids?:string[]
  target: string
  count?: number
  onClose: () => void
  onDelete: () => Promise<void>
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function remove() {
    setBusy(true)
    try {
      await onDelete()
      onClose()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Deletion failed. Try again.')
      setBusy(false)
    }
  }
  return (
    <Dialog open onOpenChange={open => { if (!open && !busy) onClose() }}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle className="wrap-anywhere">Delete {target}?</DialogTitle>
          <DialogDescription>This permanently removes the short link{count === 1 ? '' : 's'} and all associated analytics.</DialogDescription>
        </DialogHeader>
          {ids&&<LinkImpact ids={ids}/>}
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <DialogFooter>
          <Button autoFocus variant="outline" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button variant="destructive" onClick={remove} disabled={busy}>{busy ? 'Deleting…' : 'Delete'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
