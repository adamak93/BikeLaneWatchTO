/* Toronto time: converting and formatting dates. Ported from site/js/shared/core.js, site/js/map/works.js
 * and site/js/content/markdown.js.
 */
import type { SiteEvent } from '../types/event'

export const TZ = 'America/Toronto'

/** Toronto's offset from UTC at that moment, in minutes (handles daylight saving). */
export function tzOffsetMin(date: Date): number {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone: TZ, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
    }).formatToParts(date).map((x) => [x.type, x.value]),
  )
  return Math.round((Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute) - date.getTime()) / 60000)
}

/** 'YYYY-MM-DD' + 'HH:MM' in Toronto → a Date. */
export function torontoToDate(ymd: string, hm: string): Date {
  const [y, m, d] = ymd.split('-').map(Number)
  const [h, mi] = hm.split(':').map(Number)
  const guess = Date.UTC(y, m - 1, d, h, mi)
  let t = guess - tzOffsetMin(new Date(guess)) * 60000
  t = guess - tzOffsetMin(new Date(t)) * 60000
  return new Date(t)
}

/** A Date → 'YYYY-MM-DDTHH:MM' in Toronto, the format of <input type="datetime-local">. */
export const toLocalInput = (date: Date): string => new Date(date.getTime() + tzOffsetMin(date) * 60000).toISOString().slice(0, 16)

/** "Tue, Oct 13, 3:05 p.m." */
export const fmtDate = (d: Date): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone: TZ, weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(d)

/** "3:05 p.m." */
export const fmtTime = (d: Date): string => new Intl.DateTimeFormat('en-CA', { timeZone: TZ, hour: 'numeric', minute: '2-digit' }).format(d)

/** "5 min. ago", "in 2 hr.", "3 days ago". */
export function relTime(d: Date): string {
  const diff = (d.getTime() - Date.now()) / 60000
  const rtf = new Intl.RelativeTimeFormat('en', { numeric: 'auto', style: 'short' })
  const a = Math.abs(diff)
  if (a < 1) return 'just now'
  if (a < 60) return rtf.format(Math.round(diff), 'minute')
  if (a < 60 * 36) return rtf.format(Math.round(diff / 60), 'hour')
  return rtf.format(Math.round(diff / 1440), 'day')
}

// Work dates are 'YYYY-MM-DD' (config) or ISO timestamps (City permits).
const dayOf = (v: string): Date => (/^\d{4}-\d{2}-\d{2}$/.test(v) ? torontoToDate(v, '12:00') : new Date(v))

/** "Tue, Oct 13", with the year when it isn't this year. */
export function fmtDay(v: string | undefined): string {
  if (!v) return ''
  const d = dayOf(v)
  const otherYear = d.getFullYear() !== new Date().getFullYear()
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ, weekday: 'short', month: 'short', day: 'numeric', ...(otherYear && { year: 'numeric' }),
  }).format(d)
}

/** "6:00 PM" */
export const fmtClock = (d: Date): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone: TZ, hour: 'numeric', minute: '2-digit' })
    .format(d)
    .replace(/\s?([ap])\.?m\.?/i, (_, x: string) => ` ${x.toUpperCase()}M`)

/** "Fri, Oct 30 · meet 6:00 PM · ride 6:30 PM", or "Fri, Nov 13 · 7:00 PM" without a ride. */
export const fmtEventShort = (ev: Pick<SiteEvent, 'starts' | 'ride'>): string =>
  [
    new Intl.DateTimeFormat('en-CA', { timeZone: TZ, weekday: 'short', month: 'short', day: 'numeric' }).format(ev.starts),
    ...(ev.ride ? [`meet ${fmtClock(ev.starts)}`, `ride ${fmtClock(ev.ride)}`] : [fmtClock(ev.starts)]),
  ].join(' · ')

/** "Friday, October 30", for an event's details. */
export const fmtEventDay = (d: Date): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone: TZ, weekday: 'long', month: 'long', day: 'numeric' }).format(d)

/** "Oct 29, 2026", for "Last reviewed" (from a YYYY-MM-DD date, so no time zone shift). */
export const fmtUpdated = (ymd: string): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'UTC', month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(`${ymd}T12:00:00Z`))
