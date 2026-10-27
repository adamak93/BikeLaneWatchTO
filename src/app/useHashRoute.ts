// Tabs and deep links live in the URL hash, so every one of them can be shared:
//   #map, #info, #map/<report or works id>, #info/<section id>
// Old #cam/<id> links (traffic cameras are gone in v2) open the map.
import { useEffect, useState } from 'react';

export type Tab = 'map' | 'info';
export interface Route {
  tab: Tab;
  /** #map/<id>: a report or works stretch. #info/<id>: a section heading. */
  id: string | null;
}

export function parseHash(hash: string): Route {
  const [tab = '', ...rest] = hash.replace(/^#/, '').split('/');
  const id = rest.length ? decodeURIComponent(rest.join('/')) : null;
  if (tab === 'info') return { tab: 'info', id };
  if (tab === 'map') return { tab: 'map', id };
  return { tab: 'map', id: null }; // '', #cam/<id>, anything unknown
}

export function useHashRoute(): Route {
  const [route, setRoute] = useState(() => parseHash(location.hash));
  useEffect(() => {
    const onChange = () => setRoute(parseHash(location.hash));
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return route;
}
