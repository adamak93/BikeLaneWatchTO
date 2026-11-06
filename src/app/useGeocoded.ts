import { useEffect, useMemo, useRef, useState } from 'react';
import { geocode, type GeocodeResult } from '../components/map/geocode.ts';
import type { Report } from '../shared/types.ts';

const MAX_PER_PASS = 15; // Nominatim allows one request a second

/**
 * Reports with places found for the ones that gave a "Where:" but no GPS. Only shown reports are
 * looked up (`isShown`), one at a time, and each is looked up once.
 */
export function useGeocoded(reports: Report[], isShown: (r: Report) => boolean): Report[] {
  const [found, setFound] = useState<Record<string, GeocodeResult | null>>({});
  const tried = useRef(new Set<string>());

  useEffect(() => {
    const todo = reports
      .filter((r) => !r.coords && r.where && isShown(r) && !tried.current.has(r.id))
      .slice(0, MAX_PER_PASS);
    todo.forEach((r) => tried.current.add(r.id));
    (async () => {
      for (const r of todo) {
        const g = await geocode(r.where!);
        setFound((f) => ({ ...f, [r.id]: g }));
      }
    })();
  }, [reports, isShown]);

  return useMemo(
    () =>
      reports.map((r) => {
        const g = found[r.id];
        return !r.coords && g ? { ...r, coords: g.coords, approx: g.approx } : r;
      }),
    [reports, found],
  );
}
