/* Removal work: City permits (found by the Worker) plus CONFIG.ACTIVE_WORKS (entered by hand),
 * merged into one list and placed on the street network. Pure, apart from the street lookup it's given.
 */
import type { ManualWork } from '../config.ts';
import { safeUrl, toLocalInput, torontoToDate } from '../shared/core.ts';
import type { LatLng, PermitStatus, RemovalPermit } from '../shared/types.ts';
import type { PillKind } from '../components/ui/Pill.tsx';

/** One stretch of removal work, as the list and the map show it. */
export interface Work {
  /** 'permit-Tor-…' for City permits, 'works-1' for hand-entered ones */
  id: string;
  title: string;
  street: string;
  from: string | null;
  to: string | null;
  details: string;
  /** 'YYYY-MM-DD' (hand-entered) or an ISO timestamp (City permits) */
  start: string | null;
  end: string | null;
  status: PermitStatus;
  latlngs: LatLng[];
  /** The City's permit number, if this comes from a permit */
  permit: string | null;
  contractor: string | null;
  /** Where the permit can be seen (the City's map) */
  permitUrl: string | null;
  /** The news story or notice someone entered by hand */
  newsUrl: string | null;
}

/** A stretch before it's been placed on the map. */
export type UnplacedWork = Omit<Work, 'status' | 'latlngs'> & {
  status?: PermitStatus;
  latlngs?: LatLng[];
};

/** Dates are 'YYYY-MM-DD' (config) or ISO timestamps (City permits). */
const dayOf = (v: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(v) ? torontoToDate(v, '12:00') : new Date(v);

/** "Tue, Oct 13", with the year when it isn't this year. */
export function fmtDay(v: string | null | undefined, now = new Date()) {
  if (!v) return '';
  const d = dayOf(v);
  const otherYear = d.getFullYear() !== now.getFullYear();
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Toronto',
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    ...(otherYear && { year: 'numeric' }),
  }).format(d);
}

const norm = (x: string | null | undefined) =>
  String(x || '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
/** Same street and the same two cross streets, in either order. */
export const sameStretch = (
  a: Pick<Work, 'street' | 'from' | 'to'>,
  b: Pick<Work, 'street' | 'from' | 'to'>,
) =>
  norm(a.street) === norm(b.street) &&
  [norm(a.from), norm(a.to)].sort().join('|') === [norm(b.from), norm(b.to)].sort().join('|');

export function worksStatus(w: UnplacedWork, now = Date.now()): PermitStatus {
  if (!w.permit) {
    // hand-entered: whole days, in Toronto
    const today = toLocalInput(new Date(now)).slice(0, 10);
    return w.end && w.end < today ? 'ended' : w.start && w.start > today ? 'planned' : 'active';
  }
  if (w.status === 'ended' || (w.end && Date.parse(w.end) < now)) return 'ended';
  return w.start && Date.parse(w.start) > now ? 'planned' : 'active';
}

const fromPermit = (p: RemovalPermit): UnplacedWork => ({
  id: p.id,
  title: p.title,
  street: p.street,
  from: p.from,
  to: p.to,
  details: p.details,
  start: p.start,
  end: p.end,
  status: p.status,
  latlngs: p.latlngs,
  permit: p.permit,
  contractor: p.contractor,
  permitUrl: safeUrl(p.source),
  newsUrl: null,
});

const fromConfig = (w: ManualWork, i: number): UnplacedWork => ({
  id: `works-${i + 1}`,
  title: w.title || `${w.street}: ${w.from} to ${w.to}`,
  street: w.street,
  from: w.from,
  to: w.to,
  details: w.details,
  start: w.start || null,
  end: w.end || null,
  permit: null,
  contractor: null,
  permitUrl: null,
  newsUrl: safeUrl(w.source),
});

/**
 * City permits + hand-entered works → one list. A hand-entered stretch that matches a City permit
 * becomes one entry: the permit's dates and shape, plus the hand-written title, details and news link.
 */
export function mergeWorks(permits: RemovalPermit[], manual: ManualWork[]): UnplacedWork[] {
  const hand = manual.map(fromConfig);
  const merged = permits.map(fromPermit).map((p) => {
    const m = hand.find((w) => sameStretch(w, p));
    return m
      ? { ...p, title: m.title || p.title, details: m.details || p.details, newsUrl: m.newsUrl }
      : p;
  });
  return [...merged, ...hand.filter((w) => !permits.some((p) => sameStretch(w, fromPermit(p))))];
}

/** Finds the points along `street` between two cross streets (see streetBetween in src/map/intersections.ts). */
export type StreetLocator = (street: string, from: string, to: string) => Promise<LatLng[] | null>;

const ORDER: Record<PermitStatus, number> = { active: 0, planned: 1, ended: 2 };

/**
 * Gives every stretch its status and its shape on the map, underway first. Hand-entered work just
 * disappears after its end date; a City permit shows as "Permit ended" for a while (see permits.ts).
 */
export async function placeWorks(
  list: UnplacedWork[],
  locate: StreetLocator,
  now = Date.now(),
): Promise<Work[]> {
  const placed = await Promise.all(
    list.map(async (w): Promise<Work | null> => {
      const status = worksStatus(w, now);
      if (status === 'ended' && !w.permit) return null;
      const latlngs =
        w.latlngs && w.latlngs.length > 1
          ? w.latlngs
          : w.from && w.to
            ? await locate(w.street, w.from, w.to).catch(() => null)
            : null;
      if (!latlngs) {
        console.warn('Removal work: could not find', `${w.street} between ${w.from} and ${w.to}`);
        return null;
      }
      return { ...w, status, latlngs };
    }),
  );
  return placed.filter((w): w is Work => !!w).sort((a, b) => ORDER[a.status] - ORDER[b.status]);
}

/** The badge (src/components/ui/Pill.tsx), the stripe's class on the map (src/styles/map.css)
 * and the date shown on the card. */
export const WORKS_STATUS: Record<
  PermitStatus,
  { pill: string; pillKind: PillKind; lineClass: string; when: (w: Work) => string }
> = {
  active: {
    pill: '🚧 Removal underway',
    pillKind: 'works',
    lineClass: 'vm-works',
    when: (w) => (w.start ? `since ${fmtDay(w.start)}` : ''),
  },
  planned: {
    pill: '🚧 Scheduled',
    pillKind: 'planned',
    lineClass: 'vm-works vm-planned',
    when: (w) => `starts ${fmtDay(w.start)}`,
  },
  ended: {
    pill: 'Permit ended',
    pillKind: 'cleared',
    lineClass: 'vm-ended',
    when: (w) => (w.end ? `ended ${fmtDay(w.end)}` : ''),
  },
};

/** "City permit: Tue, Oct 13 – Wed, Nov 18 · Contractor", or '' for hand-entered work. */
export function permitLine(w: Work) {
  if (!w.permit) return '';
  const dates = w.start ? `: ${fmtDay(w.start)}${w.end ? ` – ${fmtDay(w.end)}` : ''}` : '';
  return `City permit${dates}${w.contractor ? ` · ${w.contractor}` : ''}`;
}

/** The links a card and popup show: the news story or notice, and the City's permit map. */
export function worksLinks(w: Work): { href: string; label: string }[] {
  const out: { href: string; label: string }[] = [];
  if (w.newsUrl) out.push({ href: w.newsUrl, label: 'Source' });
  if (w.permitUrl) out.push({ href: w.permitUrl, label: 'City permit' });
  return out;
}
