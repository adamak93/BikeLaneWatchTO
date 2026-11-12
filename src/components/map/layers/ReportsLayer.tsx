/* Crew reports as orange dots (verified) or dashed grey rings (unverified). Until the visitor moves the map,
 * it frames the reports and any removal underway. Ported from renderMarkers() in site/js/map/reports.js.
 */
import { useEffect, useEffectEvent } from 'react'
import { CONFIG } from '../../../constants/config'
import type { LatLng } from '../../../types/geo'
import type { Report } from '../../../types/report'
import type { Work } from '../../../types/works'
import { cssVar } from '../../../utils/css'
import { esc } from '../../../utils/html'
import { isWide } from '../../../utils/media'
import { STATUS_LABEL, listedReports, titleOf } from '../../../utils/reports'
import { relTime } from '../../../utils/time'
import { useMap } from '../mapContext'

type ReportsLayerProps = {
  reports: Report[]
  /** Removal underway is included when framing the map. */
  works: Work[]
  showPending: boolean
  onSelect: (id: string) => void
}

export function ReportsLayer({ reports, works, showPending, onSelect }: ReportsLayerProps) {
  const map = useMap()
  const select = useEffectEvent(onSelect)
  useEffect(() => {
    const crew = cssVar('--crew'), grey = cssVar('--pending')
    const pts: LatLng[] = []
    for (const { report: r, status } of listedReports(reports, CONFIG.EXPIRE_HOURS, showPending)) {
      if (!r.coords) continue
      const pending = status === 'pending'
      const color = pending || status === 'cleared' ? grey : crew
      map.marker('items', r.coords, {
        id: r.id, r: pending ? 9 : 12, fill: color, stroke: color, strokeWidth: 3,
        fillOpacity: pending ? 0.15 : status === 'cleared' ? 0.35 : 0.85, dash: pending ? '4 4' : null,
      })
        .bindPopup(`<div class="pop-t">${esc(titleOf(r))}</div><div>${STATUS_LABEL[status]} · ${esc(relTime(r.when))}</div>`)
        .bindTooltip(titleOf(r))
        .on('click', () => select(r.id))
      pts.push(r.coords)
    }

    if (pts.length) works.filter((w) => w.status === 'active').forEach((w) => pts.push(...w.latlngs))
    if (pts.length && !map.userMoved) {
      const wide = isWide() // phones: keep markers clear of the chips and the peeking sheet
      map.fitBounds(pts, {
        paddingTopLeft: wide ? [60, 60] : [40, 70],
        paddingBottomRight: wide ? [60, 60] : [40, 100],
        maxZoom: 15,
      })
    }
    return () => map.clearLayer('items')
  }, [map, reports, works, showPending])
  return null
}
