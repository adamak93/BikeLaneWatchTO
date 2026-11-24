/* Removal work as yellow-and-black hazard stripes: underway (solid), scheduled (faded) or permit ended
 * (grey dots).
 */
import { useEffect, useEffectEvent } from 'react'
import type { Work, WorkStatus } from '../../../types/works'
import { esc } from '../../../utils/html'
import { fmtDay } from '../../../utils/time'
import { permitLine, WORK_PILL, worksLinks } from '../../../utils/works'
import { useMap } from '../mapContext'

const CLASS: Record<WorkStatus, string> = {
  active: 'vm-works',
  planned: 'vm-works vm-planned',
  ended: 'vm-ended',
}

function popup(w: Work): string {
  const pill = WORK_PILL[w.status]
  const permit = permitLine(w)
  const when = permit
    ? `<div class="small muted">${esc(permit)}</div>`
    : w.start ? `<div class="small muted">Since ${esc(fmtDay(w.start))}</div>` : ''
  const links = worksLinks(w).map((l) => `<a href="${esc(l.href)}" target="_blank" rel="noopener">${l.label} ↗</a>`).join(' · ')
  return `<div class="pop-t"><span class="pill pill-${pill.variant}">${esc(pill.label)}</span></div><div>${esc(w.title)}</div>${when}${links}`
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
      map.polyline('works', w.latlngs, { className: CLASS[w.status], id: w.id })
        .bindTooltip(`${w.status === 'ended' ? '' : '🚧 '}${w.title}`)
        .bindPopup(() => popup(w))
        .on('click', () => select(w.id))
    }
    return () => map.clearLayer('works')
  }, [map, works])
  return null
}
