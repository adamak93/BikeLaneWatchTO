/* Moving the map by hand: drag (with a flick to coast), pinch, mouse wheel and keyboard.
 * Moves the Camera directly; tells the map about taps and when a gesture starts and ends.
 */
import { REDUCED_MOTION, type Camera } from './camera'
import type { Point } from './types'

export interface GestureHandlers {
  /** A press and release that didn't move. `target` is what was pressed. */
  onTap(e: PointerEvent, target: Element | null): void
  /** A drag or pinch began: hide the tooltip, stop updating labels so often. */
  onGestureStart(): void
  onGestureEnd(): void
  /** The visitor moved the map themselves. */
  onUserMove(): void
  onEscape(): void
}

/** Presses on these don't move the map: the popup, the zoom buttons, the attribution link. */
const UI_SELECTOR = '.vm-pop, .vm-ctrl, .vm-attr'
/** Pixels a press can wander and still count as a tap. */
const TAP_SLOP = 6

interface Drag {
  x: number
  y: number
  cx: number
  cy: number
  moved: boolean
  target: Element | null
  /** Recent [time, x, y], for the flick speed. */
  samples: [number, number, number][]
}

interface Pinch {
  /** Finger distance when it started. */
  d: number
  s: number
  /** The map point between the fingers, which stays between them. */
  world: Point
}

export class Gestures {
  private readonly el: HTMLElement
  private readonly camera: Camera
  private readonly h: GestureHandlers
  private readonly pointers = new Map<number, { x: number; y: number }>()
  private drag: Drag | null = null
  private pinch: Pinch | null = null
  private readonly listeners: [string, (e: Event) => void, AddEventListenerOptions?][]

  constructor(el: HTMLElement, camera: Camera, handlers: GestureHandlers) {
    this.el = el
    this.camera = camera
    this.h = handlers
    this.listeners = [
      ['pointerdown', (e) => this.down(e as PointerEvent)],
      ['pointermove', (e) => this.move(e as PointerEvent)],
      ['pointerup', (e) => this.up(e as PointerEvent)],
      ['pointercancel', (e) => this.cancel(e as PointerEvent)],
      ['wheel', (e) => this.wheel(e as WheelEvent), { passive: false }],
      ['keydown', (e) => this.key(e as KeyboardEvent)],
    ]
    for (const [type, fn, opts] of this.listeners) el.addEventListener(type, fn, opts)
  }

  /** A finger or mouse button is down on the map. */
  get dragging(): boolean { return this.drag !== null }

  destroy(): void {
    for (const [type, fn, opts] of this.listeners) this.el.removeEventListener(type, fn, opts)
  }

  private local(clientX: number, clientY: number): Point {
    const r = this.el.getBoundingClientRect()
    return [clientX - r.left, clientY - r.top]
  }

  private start(): void {
    this.h.onGestureStart()
    this.h.onUserMove()
  }

  private end(): void {
    this.h.onGestureEnd()
  }

  private down(e: PointerEvent): void {
    const target = e.target as Element | null
    if (target?.closest(UI_SELECTOR)) return
    if (e.pointerType === 'mouse' && e.button !== 0) return
    try { this.el.setPointerCapture(e.pointerId) } catch { /* pointer already gone; keep handling the gesture */ }
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
    this.camera.stop() // also ends a coast, which ends its gesture

    if (this.pointers.size === 1) {
      const { cx, cy } = this.camera
      this.drag = { x: e.clientX, y: e.clientY, cx, cy, moved: false, target, samples: [[performance.now(), e.clientX, e.clientY]] }
    } else if (this.pointers.size === 2) {
      if (this.drag) this.drag.moved = true // a second finger: never a tap
      const [a, b] = [...this.pointers.values()]
      const [mx, my] = this.local((a.x + b.x) / 2, (a.y + b.y) / 2)
      this.pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, s: this.camera.s, world: this.camera.screenToWorld(mx, my) }
      this.start()
    }
  }

  private move(e: PointerEvent): void {
    if (!this.pointers.has(e.pointerId)) return
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
    const cam = this.camera

    if (this.pinch && this.pointers.size >= 2) {
      const [a, b] = [...this.pointers.values()]
      const s = cam.clampS((this.pinch.s * Math.hypot(a.x - b.x, a.y - b.y)) / this.pinch.d)
      const [mx, my] = this.local((a.x + b.x) / 2, (a.y + b.y) / 2)
      cam.jump(this.pinch.world[0] - (mx - cam.W / 2) / s, this.pinch.world[1] - (my - cam.H / 2) / s, s)
      return
    }

    const g = this.drag
    if (!g) return
    const dx = e.clientX - g.x, dy = e.clientY - g.y
    if (!g.moved && Math.hypot(dx, dy) < TAP_SLOP) return
    if (!g.moved) { g.moved = true; this.start() }
    cam.jump(g.cx - dx / cam.s, g.cy - dy / cam.s)
    g.samples.push([performance.now(), e.clientX, e.clientY])
    if (g.samples.length > 6) g.samples.shift()
  }

  private up(e: PointerEvent): void {
    if (!this.pointers.has(e.pointerId)) return
    this.pointers.delete(e.pointerId)

    if (this.pinch) {
      if (this.pointers.size < 2) {
        this.pinch = null
        // One finger left: carry on as a drag from here.
        const rest = [...this.pointers.values()][0]
        const { cx, cy } = this.camera
        this.drag = rest ? { x: rest.x, y: rest.y, cx, cy, moved: true, target: null, samples: [] } : null
        if (!rest) this.end()
      }
      return
    }

    const g = this.drag
    this.drag = null
    if (!g) return
    if (!g.moved) { this.h.onTap(e, g.target); return }

    // A flick: released while still moving fast.
    const sm = g.samples
    if (!REDUCED_MOTION && sm.length >= 2) {
      const [t0, x0, y0] = sm[0], [t1, x1, y1] = sm[sm.length - 1]
      if (t1 > t0 && performance.now() - t1 < 80) {
        const vx = (x1 - x0) / (t1 - t0), vy = (y1 - y0) / (t1 - t0)
        if (Math.hypot(vx, vy) > 0.3) {
          this.camera.coast(vx, vy, () => this.end())
          return
        }
      }
    }
    this.end()
  }

  private cancel(e: PointerEvent): void {
    this.pointers.delete(e.pointerId)
    this.pinch = null
    this.drag = null
    this.end()
  }

  private wheel(e: WheelEvent): void {
    e.preventDefault()
    const dy = e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1) // lines / pages → pixels
    this.camera.stop()
    this.h.onUserMove()
    const [px, py] = this.local(e.clientX, e.clientY)
    // ctrlKey: a trackpad pinch, which sends small deltas
    this.camera.zoomAround(px, py, Math.exp(-dy * (e.ctrlKey ? 0.01 : 0.002)), false)
  }

  private key(e: KeyboardEvent): void {
    const cam = this.camera
    const step = 80 / cam.s
    const pan = ({ ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] } as Record<string, Point>)[e.key]
    if (pan) {
      e.preventDefault()
      this.h.onUserMove()
      cam.animateTo(cam.cx + pan[0], cam.cy + pan[1], cam.s, 150)
    } else if (e.key === '+' || e.key === '=') {
      this.h.onUserMove()
      cam.animateTo(cam.cx, cam.cy, cam.s * 2, 200)
    } else if (e.key === '-' || e.key === '_') {
      this.h.onUserMove()
      cam.animateTo(cam.cx, cam.cy, cam.s / 2, 200)
    } else if (e.key === 'Escape') {
      this.h.onEscape()
    }
  }
}
