/* Crew report logic. Ported from site/js/map/reports.js and list.js. */
import type { Report, ReportStatus } from '../types/report'
import type { Work } from '../types/works'

/** A status worth listing (expired reports aren't). */
export type ListedStatus = Exclude<ReportStatus, 'expired'>

export const STATUS_LABEL: Record<ListedStatus, string> = {
  active: 'Verified',
  upcoming: 'Verified · upcoming',
  pending: 'Unverified',
  cleared: 'Cleared',
}

/** Where a report stands now. `expireHours` is CONFIG.EXPIRE_HOURS. */
export function statusOf(r: Report, expireHours: number, now = Date.now()): ReportStatus {
  const age = now - r.when.getTime()
  if (age > expireHours * 3600e3) return 'expired'
  if (r.cleared) return 'cleared'
  if (!r.verified) return 'pending'
  return age < -30 * 60e3 ? 'upcoming' : 'active'
}

/** Listed and on the map: not expired, and unverified ones only when the visitor asked for them. */
export function isVisible(r: Report, expireHours: number, showPending: boolean, now = Date.now()): boolean {
  const st = statusOf(r, expireHours, now)
  return st !== 'expired' && (st !== 'pending' || showPending)
}

/** The reports to list, with their status: verified first, then upcoming (soonest first), unverified, cleared;
 * newest first within each. */
export function listedReports(reports: Report[], expireHours: number, showPending: boolean, now = Date.now()) {
  const order: Record<ListedStatus, number> = { active: 0, upcoming: 1, pending: 2, cleared: 3 }
  return reports
    .filter((r) => isVisible(r, expireHours, showPending, now))
    .map((report) => ({ report, status: statusOf(report, expireHours, now) as ListedStatus }))
    .sort((a, b) =>
      order[a.status] - order[b.status]
      || (a.status === 'upcoming' ? a.report.when.getTime() - b.report.when.getTime() : b.report.when.getTime() - a.report.when.getTime()))
}

/** One line for the sheet's handle, like "🚧 1 removal underway · 2 verified · 1 unverified". */
export function liveSummary(reports: Report[], works: Work[], expireHours: number, now = Date.now()): string {
  const statuses = reports.map((r) => statusOf(r, expireHours, now))
  const verified = statuses.filter((s) => s === 'active' || s === 'upcoming').length
  const pending = statuses.filter((s) => s === 'pending').length
  const underway = works.filter((w) => w.status === 'active').length
  const unverified = pending ? ` · ${pending} unverified` : ''
  if (underway) { // kept to one line on phones
    return `🚧 ${underway} removal${underway > 1 ? 's' : ''} underway · ${verified ? `${verified} verified` : 'no crew reports'}${unverified}`
  }
  if (verified) return `${verified} verified crew location${verified > 1 ? 's' : ''}${unverified}`
  return pending ? `No verified crews · ${pending} unverified` : 'No crews reported right now'
}

/** How many reports are hidden because they're unverified. */
export const pendingCount = (reports: Report[], expireHours: number, now = Date.now()): number =>
  reports.filter((r) => statusOf(r, expireHours, now) === 'pending').length

const firstLine = (t: string): string =>
  (t || '')
    .replace(/#\w+/g, '')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/🔴|🚧/g, '')
    .split('\n')
    .map((x) => x.trim())
    .find(Boolean) || ''

/** The "Where:" line, or the post's first line of text. */
export function titleOf(r: Pick<Report, 'where' | 'text'>): string {
  if (r.where) return r.where
  const l = firstLine(r.text)
  return l ? (l.length > 70 ? `${l.slice(0, 68)}…` : l) : 'Location not given'
}
