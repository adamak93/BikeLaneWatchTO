/* Tabs and deep links, as real paths (see src/utils/paths.ts). The server answers every page path with
 * index.html, and this works out which tab to show. Clicks on links to the site's own pages change
 * the URL with history.pushState instead of reloading, so switching tabs stays instant. That covers
 * every link on the page (content files and map popups included), with one click listener.
 */
import { useCallback, useEffect, useState } from 'react';
import { isPagePath, parseRoute, pathFromHash, type Tab } from '../utils/paths.ts';

export interface Location {
  tab: Tab;
  /** /map/<id>: a report, stretch of work or event to show */
  id: string | null;
  /** /info#<section>: a section to scroll to */
  section: string | null;
  /** Counts navigations, so following the same link twice still scrolls or focuses again */
  visit: number;
}

let visits = 0;

/**
 * Reads the address bar. Old and unknown links (#map/…, /cam/…, /typo) are replaced with the page
 * they belong to, without adding a history entry.
 */
export function readLocation(): Location {
  for (let i = 0; i < 3; i++) {
    const r = parseRoute(location.pathname, location.hash);
    if (r.kind === 'page') return { tab: r.tab, id: r.id, section: r.section, visit: ++visits };
    history.replaceState(null, '', withSearch(r.to));
  }
  return { tab: 'involved', id: null, section: null, visit: ++visits };
}

/** Keeps ?demo (and any other query) on links within the site. */
function withSearch(to: string) {
  const url = new URL(to, location.href);
  if (!url.search) url.search = location.search;
  return url.pathname + url.search + url.hash;
}

export function useRouter() {
  const [loc, setLoc] = useState<Location>(readLocation);

  /** Goes to a page of this site without reloading. Keeps ?demo. */
  const navigate = useCallback((to: string, { replace = false } = {}) => {
    history[replace ? 'replaceState' : 'pushState'](null, '', withSearch(to));
    setLoc(readLocation());
  }, []);

  useEffect(() => {
    const onPop = () => setLoc(readLocation()); // back/forward, and #section links
    // Plain clicks on links to this site's pages navigate in place. New-tab clicks and other links are left alone.
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)
        return;
      const a = (e.target as Element | null)?.closest?.('a[href]');
      if (!(a instanceof HTMLAnchorElement)) return;
      // data-reload: a real page load (the demo banner's "Live site" link leaves ?demo this way)
      if (a.target === '_blank' || a.hasAttribute('download') || a.hasAttribute('data-reload'))
        return;
      const href = a.getAttribute('href')!;
      const url = new URL((href.startsWith('#') && pathFromHash(href)) || href, location.href);
      if (url.origin !== location.origin || !isPagePath(url.pathname)) return;
      e.preventDefault();
      navigate(url.pathname + url.search + url.hash);
    };
    window.addEventListener('popstate', onPop);
    document.addEventListener('click', onClick);
    return () => {
      window.removeEventListener('popstate', onPop);
      document.removeEventListener('click', onClick);
    };
  }, [navigate]);

  return { loc, navigate };
}
