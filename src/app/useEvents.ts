import { useEffect, useState } from 'react';
import { ALL_EVENTS } from '../components/content/files.ts';
import type { SiteEvent } from '../components/content/events.ts';
import type { Section } from '../components/content/parse.ts';
import { findIntersection } from '../components/map/intersections.ts';
import type { LatLng } from '../shared/types.ts';

export interface CurrentEvent extends SiteEvent {
  /** The event's content file, for its full card on the landing page */
  sectionData: Section;
}

/**
 * Events that haven't ended yet, soonest first, with their map pins found. Re-renders when the next
 * one ends, even if the page stays open, so each card, banner and pin disappears by itself.
 */
export function useEvents(): CurrentEvent[] {
  const [now, setNow] = useState(() => Date.now());
  const [pins, setPins] = useState<Record<string, LatLng>>({});

  // Find each `at: Walmer Rd & Lowther Ave` on the map (offline, once the basemap has loaded).
  useEffect(() => {
    let cancelled = false;
    for (const { event } of ALL_EVENTS) {
      if (event.coords || !event.at) continue;
      findIntersection(...event.at)
        .then((pt) => {
          if (pt && !cancelled) setPins((p) => ({ ...p, [event.id]: pt }));
        })
        .catch(() => {});
    }
    return () => {
      cancelled = true;
    };
  }, []);

  const current = ALL_EVENTS.filter(({ event }) => +event.ends > now).map(
    ({ event, section }): CurrentEvent => ({
      ...event,
      coords: event.coords || pins[event.id] || null,
      sectionData: section,
    }),
  );

  // Redraw when the next event ends.
  const nextEnd = Math.min(...current.map((e) => +e.ends));
  useEffect(() => {
    if (!Number.isFinite(nextEnd)) return;
    const t = setTimeout(
      () => setNow(Date.now()),
      Math.min(nextEnd - Date.now() + 1000, 2 ** 31 - 1),
    );
    return () => clearTimeout(t);
  }, [nextEnd]);

  return current;
}
