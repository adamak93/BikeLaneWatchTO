/* Removal work as yellow-and-black hazard stripes: underway (solid), scheduled (faded) or permit ended
 * (grey dots). Ported from loadWorks() in site/js/map/works.js.
 */
import { useEffect, useEffectEvent } from 'react'
import type { Work, WorkStatus } from '../../../types/works'
import { esc } from '../../../utils/html'
import { fmtDay } from '../../../utils/time'
import { permitLine, worksLinks } from '../../../utils/works'
import { useMap } from '../mapContext'

const LOOK: Record<WorkStatus, { pill: string; className: string }> = {
  active: { pill: '<span class="pill pill-works">🚧 Removal underway</span>', className: 'vm-works' },
  planned: { pill: '<span class="pill pill-planned">🚧 Scheduled</span>', className: 'vm-works vm-planned' },
  ended: { pill: '<span class="pill pill-cleared">Permit ended</span>', className: 'vm-ended' },
}

function popup(w: Work): string {
  const permit = permitLine(w)
  const when = permit
    ? `<div class="small muted">${esc(permit)}</div>`
    : w.start ? `<div class="small muted">Since ${esc(fmtDay(w.start))}</div>` : ''
  const links = worksLinks(w).map((l) => `<a href="${esc(l.href)}" target="_blank" rel="noopener">${l.label} ↗</a>`).join(' · ')
  return `<div class="pop-t">${LOOK[w.status].pill}</div><div>${esc(w.title)}</div>${when}${links}`
}

type WorksLayerProps = {
  works: Work[]
  onSelect: (id: string) => void
}

export function WorksLayer({ works, onSelect }: WorksLayerProps) {
  const map = useMap()
  const select = useEffectEvent(onSelect)
  useEffect(() => {
    for (const w of works) {
      map.polyline('works', w.latlngs, { className: LOOK[w.status].className, id: w.id })
        .bindTooltip(`${w.status === 'ended' ? '' : '🚧 '}${w.title}`)
        .bindPopup(() => popup(w))
        .on('click', () => select(w.id))
    }
    return () => map.clearLayer('works')
  }, [map, works])
  return null
}
