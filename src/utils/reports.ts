/* Crew reports: what state each one is in, whether it's shown, and what it's called. Pure. */
import { CONFIG } from '../config.ts';
import type { Report } from '../shared/types.ts';
import type { PillKind } from '../components/ui/Pill.tsx';

/**
 * active    verified, happening now
 * upcoming  verified, about a time more than 30 minutes from now (a posted notice of work)
 * pending   not verified by a trusted source yet
 * cleared   a trusted source said the crew has left
 * expired   more than EXPIRE_HOURS after its time: not shown at all
 */
export type ReportStatus = 'active' | 'upcoming' | 'pending' | 'cleared' | 'expired';

export function statusOf(
  s: Pick<Report, 'when' | 'cleared' | 'verified'>,
  now = Date.now(),
): ReportStatus {
  const age = now - s.when.getTime();
  if (age > CONFIG.EXPIRE_HOURS * 3600e3) return 'expired';
  if (s.cleared) return 'cleared';
  if (!s.verified) return 'pending';
  return age < -30 * 60e3 ? 'upcoming' : 'active';
}

/** Shown in the list and on the map: not expired, and unverified ones only when the visitor asked for them. */
export const isVisible = (s: Report, showPending: boolean, now = Date.now()) => {
  const st = statusOf(s, now);
  return st !== 'expired' && (st !== 'pending' || showPending);
};

/** The status badge: its look (src/components/ui/Pill.tsx) and words. */
export const PILL: Record<Exclude<ReportStatus, 'expired'>, { kind: PillKind; label: string }> = {
  active: { kind: 'verified', label: 'Verified' },
  upcoming: { kind: 'upcoming', label: 'Verified · upcoming' },
  pending: { kind: 'pending', label: 'Unverified' },
  cleared: { kind: 'cleared', label: 'Cleared' },
};

const firstLine = (t: string) =>
  (t || '')
    .replace(/#\w+/g, '')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/🔴|🚧/g, '')
    .split('\n')
    .map((x) => x.trim())
    .find(Boolean) || '';

/** The report's "Where:", or the first line of its text. */
export function titleOf(s: Pick<Report, 'where' | 'text'>) {
  if (s.where) return s.where;
  const l = firstLine(s.text);
  return l ? (l.length > 70 ? `${l.slice(0, 68)}…` : l) : 'Location not given';
}

const ORDER: Record<ReportStatus, number> = {
  active: 0,
  upcoming: 1,
  pending: 2,
  cleared: 3,
  expired: 4,
};

/** The list's order: happening now first (newest first), then upcoming (soonest first), unverified, cleared. */
export function sortReports(list: Report[], now = Date.now()) {
  return [...list].sort((a, b) => {
    const sa = statusOf(a, now);
    const sb = statusOf(b, now);
    return ORDER[sa] - ORDER[sb] || (sa === 'upcoming' ? +a.when - +b.when : +b.when - +a.when);
  });
}

/** The one line on the sheet's handle (phones) or the sidebar's heading (desktop). Kept to one line on phones. */
export function summary(reports: Report[], removalsUnderway: number, now = Date.now()) {
  const verified = reports.filter((s) => ['active', 'upcoming'].includes(statusOf(s, now))).length;
  const pending = reports.filter((s) => statusOf(s, now) === 'pending').length;
  const unverified = pending ? ` · ${pending} unverified` : '';
  if (removalsUnderway) {
    const n = removalsUnderway;
    return `🚧 ${n} removal${n > 1 ? 's' : ''} underway · ${verified ? `${verified} verified` : 'no crew reports'}${unverified}`;
  }
  if (verified) return `${verified} verified crew location${verified > 1 ? 's' : ''}${unverified}`;
  return pending ? `No verified crews · ${pending} unverified` : 'No crews reported right now';
}
