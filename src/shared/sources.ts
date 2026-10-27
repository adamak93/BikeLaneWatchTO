// What each source is allowed to claim, and the status words that follow from it.
// See "Accuracy" in docs/rewrite-plan.md: nothing on the site claims more than its source does.
import { dayOf, todayToronto } from './core.ts';
import type { Report, Source, SourceKind, Work } from './types.ts';

/** The City's public map of road restrictions, where anyone can look up a permit. */
export const CITY_MAP_URL =
  'https://www.toronto.ca/services-payments/streets-parking-transportation/road-restrictions-closures/restrictions-map/';

export const SOURCE_NAMES: Record<SourceKind, string> = {
  'city-permit': 'City of Toronto permit',
  mto: 'Ministry of Transportation',
  organizers: 'Organizers',
  'trusted-bluesky': 'Trusted source on Bluesky',
  community: 'Community report',
};

// ───────── Crew reports ─────────

export type ReportStatus = 'confirmed' | 'upcoming' | 'unverified' | 'cleared' | 'expired';

export const REPORT_STATUS: Record<
  Exclude<ReportStatus, 'expired'>,
  { label: string; rank: number }
> = {
  confirmed: { label: 'Confirmed on site', rank: 0 },
  upcoming: { label: 'Upcoming', rank: 1 },
  unverified: { label: 'Unverified report', rank: 2 },
  cleared: { label: 'Cleared', rank: 3 },
};

/**
 * A report counts for `reportHours` after its "When" time. Reports a trusted source hasn't
 * confirmed are always shown, tagged as unverified.
 */
export function reportStatus(r: Report, reportHours: number, now = Date.now()): ReportStatus {
  const age = now - Date.parse(r.when);
  if (age > reportHours * 3600e3) return 'expired';
  if (r.cleared) return 'cleared';
  if (!r.verifiedBy.length) return 'unverified';
  return age < -30 * 60e3 ? 'upcoming' : 'confirmed';
}

// ───────── Removal work ─────────

export type WorkStatus = 'confirmed' | 'notice' | 'permit' | 'scheduled' | 'ended';

/** Strongest first. A stretch with several sources takes the strongest status any of them supports. */
export const WORK_STATUS: Record<WorkStatus, { label: string; rank: number; current: boolean }> = {
  confirmed: { label: 'Removal confirmed underway', rank: 0, current: true },
  notice: { label: 'MTO says work is underway', rank: 1, current: true },
  permit: { label: 'City permit active', rank: 2, current: true },
  scheduled: { label: 'Scheduled', rank: 3, current: true },
  ended: { label: 'Ended', rank: 4, current: false },
};

type Phase = 'before' | 'during' | 'after';

/** Where today falls in a source's period. Whole days ('YYYY-MM-DD') compare in Toronto time. */
function phase(s: Source, now: number): Phase {
  const wholeDays = (v: string | null | undefined) => !v || /^\d{4}-\d{2}-\d{2}$/.test(v);
  if (wholeDays(s.start) && wholeDays(s.end)) {
    const today = todayToronto(new Date(now));
    if (s.end && s.end < today) return 'after';
    if (s.start && s.start > today) return 'before';
    return 'during';
  }
  if (s.end && dayOf(s.end).getTime() < now) return 'after';
  if (s.start && dayOf(s.start).getTime() > now) return 'before';
  return 'during';
}

/** What one source supports on its own. */
export function sourceStatus(s: Source, now = Date.now()): WorkStatus {
  if (s.dropped) return 'ended';
  const p = phase(s, now);
  if (p === 'after') return 'ended';
  if (p === 'before') return 'scheduled';
  if (s.kind === 'organizers' || s.kind === 'trusted-bluesky') return 'confirmed';
  if (s.kind === 'mto') return 'notice';
  return 'permit';
}

export function workStatus(w: Pick<Work, 'sources'>, now = Date.now()): WorkStatus {
  let best: WorkStatus = 'ended';
  for (const s of w.sources) {
    const st = sourceStatus(s, now);
    if (WORK_STATUS[st].rank < WORK_STATUS[best].rank) best = st;
  }
  return best;
}

/** The earliest start and latest end any source gives, for the card's "since …" line. */
export function workPeriod(w: Pick<Work, 'sources'>): { start: string | null; end: string | null } {
  const starts = w.sources.map((s) => s.start).filter((v): v is string => !!v);
  const ends = w.sources.map((s) => s.end).filter((v): v is string => !!v);
  const t = (v: string) => dayOf(v).getTime();
  return {
    start: starts.sort((a, b) => t(a) - t(b))[0] ?? null,
    end: ends.sort((a, b) => t(b) - t(a))[0] ?? null,
  };
}
