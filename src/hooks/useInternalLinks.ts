/* Plain <a href> links to this site's pages navigate in place, like a router <Link>. They come from HTML that
 * React doesn't render: map popups ("Open larger →" a camera) and, later, the Markdown content. Old
 * #tab/section links are rewritten to their paths. New-tab clicks, outside links and data-reload links are
 * left alone. Ported from wireLinks() in site/js/router.js.
 */
import { useEffect } from 'react'
import { useNavigate } from 'react-router'
import { isPagePath, pathFromHash, withSearch } from '../utils/paths'

export function useInternalLinks(): void {
  const navigate = useNavigate()
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      // Router <Link>s handle their own clicks first (React listens below document), so they arrive prevented.
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
      const a = (e.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null
      if (!a || a.target === '_blank' || a.hasAttribute('download') || a.hasAttribute('data-reload')) return
      const href = a.getAttribute('href') || ''
      const url = new URL((href.startsWith('#') && pathFromHash(href)) || href, location.href)
      if (url.origin !== location.origin || !isPagePath(url.pathname)) return
      e.preventDefault()
      navigate(withSearch(url.pathname + url.search + url.hash, location.search))
    }
    document.addEventListener('click', onClick)
    return () => document.removeEventListener('click', onClick)
  }, [navigate])
}
