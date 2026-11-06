import { useEffect, useState } from 'react';
import { CONFIG } from '../config.ts';
import { streetBetween } from '../components/map/intersections.ts';
import type { RemovalPermit } from '../shared/types.ts';
import { mergeWorks, placeWorks, type Work } from '../utils/works.ts';

/**
 * Removal work for the map and the list: City permits merged with CONFIG.ACTIVE_WORKS and placed on
 * the street network. Only while live reports are on; otherwise the map shows only the lanes at risk.
 */
export function useWorks(permits: RemovalPermit[], live: boolean): Work[] {
  const [works, setWorks] = useState<Work[]>([]);
  useEffect(() => {
    if (!live) return;
    let cancelled = false; // newer permits arrived while these were being placed
    placeWorks(mergeWorks(permits, CONFIG.ACTIVE_WORKS), streetBetween).then((w) => {
      if (!cancelled) setWorks(w);
    });
    return () => {
      cancelled = true;
    };
  }, [permits, live]);
  return live ? works : [];
}
