/* Bike lanes already taken out, as a grey broken line drawn over the red "at risk" lane. */
import { useEffect, useEffectEvent } from 'react'
import type { RemovedLane } from '../../../types/works'
import { esc } from '../../../utils/html'
import { safeUrl } from '../../../utils/url'
import { useMap } from '../mapContext'

function popup(r: RemovedLane): string {
  const href = safeUrl(r.source)
  return `<div class="pop-t"><span class="pill pill-removed">Removed</span></div><div>${esc(r.title)}</div>`
    + `<div class="small muted">${esc(r.when)}</div>`
    + (href ? `<a href="${esc(href)}" target="_blank" rel="noopener">Source ↗</a>` : '')
}

type RemovedLayerProps = {
  removed: RemovedLane[]
  /** A line was tapped: highlight its card. */
  onSelect: (id: string) => void
}

export function RemovedLayer({ removed, onSelect }: RemovedLayerProps) {
  const map = useMap()
  const select = useEffectEvent(onSelect)
  useEffect(() => {
    for (const r of removed) {
      map.polyline('removed', r.latlngs, { className: 'vm-removed', id: r.id })
        .bindTooltip(`Removed: ${r.title}`)
        .bindPopup(() => popup(r))
        .on('click', () => select(r.id))
    }
    return () => map.clearLayer('removed')
  }, [map, removed])
  return null
}
