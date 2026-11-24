/* Wording for removal work and City work. */
import { CITY_RESTRICTIONS_MAP } from '../constants/urls'
import type { PillVariant } from '../components/ui/Pill'
import type { CityWork, Work, WorkStatus } from '../types/works'
import { fmtDay } from './time'
import { safeUrl } from './url'

/** "Tue, Oct 13 – Fri, Nov 20", either end optional. */
const dayRange = (start?: string, end?: string): string =>
  `${start ? fmtDay(start) : ''}${end ? ` – ${fmtDay(end)}` : ''}`

/** "City permit: Tue, Oct 13 – Fri, Nov 20 · Contractor", or '' for hand-entered work. */
export function permitLine(w: Work): string {
  if (!w.permit) return ''
  const dates = w.start ? `: ${dayRange(w.start, w.end)}` : ''
  return `City permit${dates}${w.contractor ? ` · ${w.contractor}` : ''}`
}

/** The status pill on removal work, for the map popup and the card. */
export const WORK_PILL: Record<WorkStatus, { variant: PillVariant; label: string }> = {
  active: { variant: 'works', label: '🚧 Removal underway' },
  planned: { variant: 'planned', label: '🚧 Scheduled' },
  ended: { variant: 'cleared', label: 'Permit ended' },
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
export const cityWorkDates = (w: CityWork): string => dayRange(w.start, w.end)

/** "City permit: Tue, Oct 13 – Fri, Nov 20", for the map popup and the card. */
export const cityWorkPermitLine = (w: CityWork): string => `City permit: ${cityWorkDates(w)}`

/** "City work", or "City work · starts Tue, Oct 13" before it begins. */
export const cityWorkPillText = (w: CityWork): string =>
  cityWorkStarted(w) ? 'City work' : `City work · starts ${fmtDay(w.start)}`

/** The permit's page on the City's map, or the map itself. */
export const cityWorkHref = (w: CityWork): string => safeUrl(w.source) || CITY_RESTRICTIONS_MAP
