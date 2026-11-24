/* Section links (/info#legal-help, /#town-hall) that arrive before their section exists: once `ready`,
 * if the #section is inside `ref`, scroll to it. AppLayout handles sections that are already on the page.
 */
import { useEffect, useEffectEvent, type RefObject } from 'react'
import { useLocation } from 'react-router'

export function useScrollToHash(ref: RefObject<HTMLElement | null>, ready: boolean) {
  const { hash } = useLocation()
  const scroll = useEffectEvent(() => {
    if (!hash) return
    const el = document.getElementById(decodeURIComponent(hash.slice(1)))
    if (el && ref.current?.contains(el) && el.offsetParent) el.scrollIntoView({ block: 'start' })
  })
  // Only when it becomes ready, not on every hash change.
  useEffect(() => {
    if (ready) scroll()
  }, [ready])
}
