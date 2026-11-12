import { useEffect, useEffectEvent } from 'react'

/**
 * Runs `fn` now, then every `ms` while the page is visible, and again whenever the visitor comes back to
 * the tab. Stops when `enabled` is false or the component unmounts. `fn` can change between renders.
 */
export function usePolling(fn: () => unknown, ms: number, enabled = true): void {
  const run = useEffectEvent(fn)
  useEffect(() => {
    if (!enabled) return
    const tick = () => { if (!document.hidden) run() }
    run()
    const timer = setInterval(tick, ms)
    document.addEventListener('visibilitychange', tick)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [ms, enabled])
}
