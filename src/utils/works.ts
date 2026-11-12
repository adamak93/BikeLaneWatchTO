/* Wording for removal work and City work. Ported from site/js/map/works.js and city-work.js. */
import type { CityWork, Work } from '../types/works'
import { fmtDay } from './time'
import { safeUrl } from './url'

/** "City permit: Tue, Oct 13 – Fri, Nov 20 · Contractor", or '' for hand-entered work. */
export function permitLine(w: Work): string {
  if (!w.permit) return ''
  const dates = w.start ? `: ${fmtDay(w.start)}${w.end ? ` – ${fmtDay(w.end)}` : ''}` : ''
  return `City permit${dates}${w.contractor ? ` · ${w.contractor}` : ''}`
}

/** The links a removal work card shows: its news source and/or its City permit. */
export function worksLinks(w: Work): { href: string; label: string }[] {
  const links = [
    { href: safeUrl(w.news || (!w.permit ? w.source : undefined)), label: 'Source' },
    { href: w.permit ? safeUrl(w.source) : null, label: 'City permit' },
  ]
  return links.filter((l): l is { href: string; label: string } => !!l.href)
}

export const cityWorkStarted = (w: CityWork, now = Date.now()): boolean => !w.start || Date.parse(w.start) <= now

/** "Tue, Oct 13 – Fri, Nov 20" */
export const cityWorkDates = (w: CityWork): string => `${w.start ? fmtDay(w.start) : ''}${w.end ? ` – ${fmtDay(w.end)}` : ''}`
