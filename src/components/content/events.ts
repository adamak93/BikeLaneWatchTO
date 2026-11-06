/* Events (rides, rallies): one file each in content/events/. Their settings say when and where;
 * each event shows until it ends, then hides itself. Pure, so the tests use it too.
 *
 * Settings: starts, ride (optional), ends as "YYYY-MM-DD HH:MM" Toronto time; place; the map pin as
 * `at` (an intersection, found offline in the basemap) or `lat` and `lng`; link and linkLabel (where
 * updates are posted); banner (the line shown on every tab).
 */
import { TZ, torontoToDate } from '../../shared/core.ts';
import type { LatLng } from '../../shared/types.ts';
import type { Section } from './parse.ts';

export interface SiteEvent {
  /** 'event-critical-mass': the event's id on the map (/map/event-critical-mass) */
  id: string;
  /** The section id: the event's link on the landing page (/#critical-mass) */
  section: string;
  title: string;
  starts: Date;
  ride: Date | null;
  ends: Date;
  place: string;
  /** The two streets of `at`, or null when the file gives lat and lng instead */
  at: [string, string] | null;
  /** Null until the intersection has been found on the map */
  coords: LatLng | null;
  link: string | null;
  linkLabel: string;
  banner: string;
}

const WHEN = /^(\d{4}-\d{2}-\d{2})[ T](\d{1,2}:\d{2})$/;
/** '2026-10-30 18:00' (Toronto) → a Date, or null if it isn't written that way. */
export const toDate = (v: string | undefined) => {
  const m = WHEN.exec(String(v || '').trim());
  return m ? torontoToDate(m[1]!, m[2]!) : null;
};

/** "Friday, October 30" */
export const fmtEventDay = (d: Date) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: TZ, weekday: 'long', month: 'long', day: 'numeric' }).format(d);

/** "6:30 PM" */
export const fmtClock = (d: Date) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: TZ, hour: 'numeric', minute: '2-digit' })
    .format(d)
    .replace(/\s?([ap])\.?m\.?/i, (_, x: string) => ` ${x.toUpperCase()}M`);

/** "Fri, Oct 30 · meet 6:00 PM · ride 6:30 PM", for the map popup and cards. */
export const fmtEventShort = (ev: Pick<SiteEvent, 'starts' | 'ride'>) =>
  [
    new Intl.DateTimeFormat('en-CA', { timeZone: TZ, weekday: 'short', month: 'short', day: 'numeric' }).format(ev.starts),
    `meet ${fmtClock(ev.starts)}`,
    ev.ride && `ride ${fmtClock(ev.ride)}`,
  ]
    .filter(Boolean)
    .join(' · ');

/** "Walmer Rd & Lowther Ave" → ['Walmer Rd', 'Lowther Ave'], or null if it isn't two streets. */
export const streetsOf = (at: string | undefined): [string, string] | null => {
  const p = String(at || '')
    .split(/\s+(?:&|and|at)\s+|\s*[&/]\s*/i)
    .map((x) => x.trim())
    .filter(Boolean);
  return p.length === 2 ? [p[0]!, p[1]!] : null;
};

export const hasLatLng = (m: Record<string, string>) => m.lat !== undefined && m.lng !== undefined;

/** The event in a section's settings, or null if they're incomplete. */
export function eventOf(s: Section): SiteEvent | null {
  const m = s.meta;
  const starts = toDate(m.starts);
  const ride = m.ride ? toDate(m.ride) : null;
  const ends = toDate(m.ends);
  const coords: LatLng | null = hasLatLng(m) ? [Number(m.lat), Number(m.lng)] : null;
  const at = streetsOf(m.at);
  if (!starts || !ends || !m.place || !(coords ? coords.every(Number.isFinite) : at)) return null;
  return {
    id: `event-${s.id}`,
    section: s.id,
    title: s.title,
    starts,
    ride,
    ends,
    place: m.place,
    at: coords ? null : at,
    coords,
    link: m.link || null,
    linkLabel: m.linkLabel || 'Updates',
    banner: m.banner || s.title,
  };
}
