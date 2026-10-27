// Ordering and summarising the list. Pure functions, tested in logic.test.ts.
import { REPORT_STATUS, WORK_STATUS, workPeriod } from '../../shared/sources.ts';
import type { ReportItem, WorkItem } from '../../app/appContext.ts';

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** Confirmed, upcoming, unverified, cleared. Upcoming soonest first; the rest newest first. */
export function orderReports(items: ReportItem[]): ReportItem[] {
  return [...items].sort((a, b) => {
    const rank = REPORT_STATUS[a.status].rank - REPORT_STATUS[b.status].rank;
    if (rank) return rank;
    const ta = Date.parse(a.report.when);
    const tb = Date.parse(b.report.when);
    return a.status === 'upcoming' ? ta - tb : tb - ta;
  });
}

/** Current works first (strongest status, then earliest start); ended works go last in the list. */
export function splitWorks(works: WorkItem[]): { current: WorkItem[]; ended: WorkItem[] } {
  const start = (w: WorkItem) => workPeriod(w.work).start ?? '';
  const sorted = [...works].sort(
    (a, b) =>
      WORK_STATUS[a.status].rank - WORK_STATUS[b.status].rank || start(a).localeCompare(start(b)),
  );
  return {
    current: sorted.filter((w) => WORK_STATUS[w.status].current),
    ended: sorted.filter((w) => !WORK_STATUS[w.status].current),
  };
}

/** The one-line summary at the top of the list. Short enough for one line on a phone. */
export function summary(reports: ReportItem[], works: WorkItem[]): string {
  const underway = works.filter((w) => w.status === 'confirmed' || w.status === 'notice').length;
  const permits = works.filter((w) => w.status === 'permit').length;
  const confirmed = reports.filter(
    (r) => r.status === 'confirmed' || r.status === 'upcoming',
  ).length;
  const unverified = reports.filter((r) => r.status === 'unverified').length;

  const parts: string[] = [];
  if (underway) parts.push(`🚧 ${plural(underway, 'removal')} underway`);
  if (permits) parts.push(plural(permits, 'active permit'));
  if (confirmed)
    parts.push(
      parts.length ? `${confirmed} confirmed` : `${plural(confirmed, 'confirmed crew report')}`,
    );
  if (unverified) parts.push(`${unverified} unverified`);
  return parts.length ? parts.join(' · ') : 'No crews reported right now';
}
