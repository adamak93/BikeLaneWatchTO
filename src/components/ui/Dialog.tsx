/* A native <dialog> shown as a modal sheet (.sheet-dialog in dialogs.css). Clicking the dark backdrop or
 * pressing Escape closes it.
 */
import { useEffect, useRef, type ReactNode } from 'react'

type DialogProps = {
  id?: string
  open: boolean
  onClose: () => void
  children: ReactNode
}

export function Dialog({ id, open, onClose, children }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open && !d.open) d.showModal()
    else if (!open && d.open) d.close()
  }, [open])

  return (
    <dialog
      ref={ref}
      id={id}
      className="sheet-dialog"
      // Escape closes the dialog itself. Closing it because `open` went false fires this too: skip that one.
      onClose={() => { if (open) onClose() }}
      onClick={(e) => { if (e.target === e.currentTarget) onClose() }}
    >
      {children}
    </dialog>
  )
}

/** The title row with a ✕ button. */
export function DialogHeader({ title, onClose }: { title: ReactNode; onClose: () => void }) {
  return (
    <div className="d-head">
      <h3>{title}</h3>
      <button type="button" className="icon-btn" aria-label="Close" onClick={onClose}>✕</button>
    </div>
  )
}
