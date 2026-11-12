/* Phones: the map's sheet follows a finger dragged up or down on its handle, then settles open or closed
 * (by where it was let go, or by a flick). A tap opens and closes it. Desktop: it's a sidebar, so nothing.
 * Ported from enableSheetSwipe() in legacy/site/js/map/sheet.js.
 *
 * While dragging, the sheet is moved directly (style.transform), not through React state, so a drag
 * doesn't re-render the page on every pointer move.
 */
import { useRef, type MouseEvent, type PointerEvent } from 'react'
import { isWide } from '../utils/media'

/** The handle's height, shown while closed (map.css). */
const PEEK = 68
/** Movement under this many pixels is still a tap. */
const TAP_SLOP = 6
/** px/ms: let go faster than this and it goes the way it was flicked. */
const FLICK = 0.4

interface Drag {
  id: number
  y0: number
  /** Where the sheet started: 0 open, closedY closed. */
  base: number
  closedY: number
  y: number
  t: number
  /** px/ms, + is downward. */
  v: number
  moved: boolean
}

export function useSheetDrag(open: boolean, setOpen: (open: boolean) => void) {
  const sheetRef = useRef<HTMLDivElement>(null)
  const drag = useRef<Drag | null>(null)
  const draggedAt = useRef(-1e9)

  const end = (e: PointerEvent) => {
    const d = drag.current
    if (!d || e.pointerId !== d.id) return
    drag.current = null
    if (!d.moved) return // a tap: onClick toggles it
    const sh = sheetRef.current
    sh?.classList.remove('dragging')
    if (sh) sh.style.transform = ''
    setOpen(Math.abs(d.v) > FLICK ? d.v < 0 : d.y < d.closedY / 2)
    draggedAt.current = e.timeStamp // ignore the click that follows a drag
  }

  const handleProps = {
    onClick: (e: MouseEvent) => {
      if (!isWide() && e.timeStamp - draggedAt.current > 400) setOpen(!open)
    },
    onPointerDown: (e: PointerEvent) => {
      const sh = sheetRef.current
      if (!sh || isWide() || (e.pointerType === 'mouse' && e.button !== 0)) return
      const closedY = sh.offsetHeight - PEEK
      drag.current = { id: e.pointerId, y0: e.clientY, base: open ? 0 : closedY, closedY, y: 0, t: e.timeStamp, v: 0, moved: false }
    },
    onPointerMove: (e: PointerEvent<HTMLElement>) => {
      const d = drag.current
      const sh = sheetRef.current
      if (!d || !sh || e.pointerId !== d.id) return
      const dy = e.clientY - d.y0
      if (!d.moved && Math.abs(dy) < TAP_SLOP) return
      if (!d.moved) {
        d.moved = true
        e.currentTarget.setPointerCapture(e.pointerId)
        sh.classList.add('dragging')
      }
      const y = Math.min(d.closedY, Math.max(0, d.base + dy))
      d.v = (y - d.y) / Math.max(1, e.timeStamp - d.t)
      d.y = y
      d.t = e.timeStamp
      sh.style.transform = `translateY(${y}px)`
    },
    onPointerUp: end,
    onPointerCancel: end,
  }

  return { sheetRef, handleProps }
}
