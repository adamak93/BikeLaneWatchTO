/* Regular City work on the at-risk streets as dashed purple lines (or a dot, for work at one spot), in the
 * City's own words.
 */
import { useEffect, useEffectEvent } from 'react'
import type { CityWork } from '../../../types/works'
import { cssVar } from '../../../utils/css'
import { esc } from '../../../utils/html'
import { cityWorkHref, cityWorkPermitLine, cityWorkPillText, cityWorkStarted } from '../../../utils/works'
import { useMap } from '../mapContext'

const short = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s)

function popup(w: CityWork): string {
  return `<div class="pop-t"><span class="pill pill-city">${esc(cityWorkPillText(w))}</span></div>`
    + `<div>${esc(w.title)}</div>`
    + `<div class="small">${esc(short(w.details || '', 90))}</div>`
    + `<div class="small muted">${esc(cityWorkPermitLine(w))}</div>`
    + `<a href="${esc(cityWorkHref(w))}" target="_blank" rel="noopener">City map ↗</a>`
}

type CityWorkLayerProps = {
  items: CityWork[]
  /** A line was tapped: highlight its card. */
  onSelect: (id: string) => void
}

export function CityWorkLayer({ items, onSelect }: CityWorkLayerProps) {
  const map = useMap()
  const select = useEffectEvent(onSelect)
  useEffect(() => {
    for (const w of items) {
      const className = `vm-city${cityWorkStarted(w) ? '' : ' vm-planned'}`
      const overlay = w.latlngs.length > 1
        ? map.polyline('city', w.latlngs, { className, id: w.id })
        : map.marker('city', w.latlngs[0], { className, id: w.id, r: 6, fill: cssVar('--city'), fillOpacity: 0.5 })
      overlay.bindTooltip(`City work: ${w.title}`).bindPopup(() => popup(w)).on('click', () => select(w.id))
    }
    return () => map.clearLayer('city')
  }, [map, items])
  return null
}
