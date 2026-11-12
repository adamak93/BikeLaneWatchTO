/* Events as pink pins with their emoji, on top of everything else. Ported from draw() in site/js/events.js. */
import { useEffect, useEffectEvent } from 'react'
import type { SiteEvent } from '../../../types/event'
import { cssVar } from '../../../utils/css'
import { esc } from '../../../utils/html'
import { fmtEventShort } from '../../../utils/time'
import { useMap } from '../mapContext'

type EventLayerProps = {
  events: SiteEvent[]
  onSelect: (id: string) => void
}

export function EventLayer({ events, onSelect }: EventLayerProps) {
  const map = useMap()
  const select = useEffectEvent(onSelect)
  useEffect(() => {
    const color = cssVar('--event')
    for (const e of events) {
      if (!e.coords) continue // its intersection hasn't been found
      map.marker('event', e.coords, { id: e.id, shape: 'pin', fill: color, glyph: e.icon, title: e.title })
        .bindTooltip(`${e.title} · ${fmtEventShort(e)}`)
        .bindPopup(() =>
          `<div class="pop-t"><span class="pill pill-event">${esc(e.kind)}</span></div>`
          + `<div><b>${esc(e.title)}</b></div><div>${esc(fmtEventShort(e))}</div>`
          + `<div class="small muted">${esc(e.place)}</div><a href="/#${esc(e.section)}">Details →</a>`)
        .on('click', () => select(e.id))
    }
    return () => map.clearLayer('event')
  }, [map, events])
  return null
}
