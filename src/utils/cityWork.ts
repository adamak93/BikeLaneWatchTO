/* Regular City work on the at-risk streets (water mains, utilities, repaving…), from the City's
 * road-restriction permits (RoDARS), found by the Worker. Shown so people who see a closed bike lane
 * can check what the work is before assuming it's a removal. Always in the City's own words: we
 * don't claim any of it is or isn't a removal, because a removal worded unusually would land here too.
 */
import { safeUrl } from '../shared/core.ts';
import type { Permit } from '../shared/types.ts';
import { fmtDay } from './works.ts';

export const CITY_MAP_URL =
  'https://www.toronto.ca/services-payments/streets-parking-transportation/road-restrictions-closures/restrictions-map/';

export const hasStarted = (w: Permit, now = Date.now()) => !w.start || Date.parse(w.start) <= now;
export const hasEnded = (w: Permit, now = Date.now()) => !!w.end && Date.parse(w.end) < now;

/** Only work that's on the map and not over yet. */
export const currentCityWork = (list: Permit[], now = Date.now()) =>
  list.filter((w) => w.latlngs?.length && !hasEnded(w, now));

/** "Tue, Oct 13 – Wed, Nov 18" */
export const cityWorkDates = (w: Permit) =>
  `${w.start ? fmtDay(w.start) : ''}${w.end ? ` – ${fmtDay(w.end)}` : ''}`;

/** "City work", or "City work · starts Tue, Oct 13" before it starts. */
export const cityWorkPill = (w: Permit, now = Date.now()) =>
  hasStarted(w, now) ? 'City work' : `City work · starts ${fmtDay(w.start)}`;

export const cityWorkLink = (w: Permit) => safeUrl(w.source) || CITY_MAP_URL;

export const shorten = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
