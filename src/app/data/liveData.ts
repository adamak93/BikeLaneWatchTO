// Pure rules for which data the app trusts. Kept apart from the hook so they're easy to test.
import type { WorkEntry } from '../../shared/content.ts';
import type { Saved, StatusPayload, Work } from '../../shared/types.ts';

/** The Worker saves at least every 15 min (reports) and 60 min (permits); older means it's stuck. */
export const FRESH_MINUTES = { bluesky: 20, permits: 120 };

export const isFresh = (
  part: Saved<unknown> | null | undefined,
  minutes: number,
  now = Date.now(),
) => !!part?.data && now - Date.parse(part.checked) < minutes * 60e3;

/**
 * Which parts of /api/status to use. Reports that are missing or stale are read from Bluesky in the
 * browser instead; permits have no browser fallback.
 */
export function pickStatus(status: StatusPayload | null, now = Date.now()) {
  return {
    bluesky: status && isFresh(status.bluesky, FRESH_MINUTES.bluesky, now) ? status.bluesky : null,
    permits: status && isFresh(status.permits, FRESH_MINUTES.permits, now) ? status.permits : null,
  };
}

/** A hand-entered stretch from content/works/ → a Work with its source. */
export function workFromEntry(e: WorkEntry): Work {
  return {
    id: `works-${e.name}`,
    street: e.street,
    from: e.from,
    to: e.to,
    title: e.title,
    details: e.details,
    latlngs: [],
    sources: [
      {
        kind: e.source,
        label: e.source === 'mto' ? 'Ministry of Transportation' : 'Organizers',
        url: e.link,
        asOf: e.confirmed,
        start: e.start,
        end: e.end,
      },
    ],
  };
}

/** Puts the Worker's "last checked" time on each permit source, for the card's "checked" line. */
export const withChecked = (works: Work[], checked: string): Work[] =>
  works.map((w) => ({
    ...w,
    sources: w.sources.map((s) => (s.kind === 'city-permit' ? { ...s, checked } : s)),
  }));
