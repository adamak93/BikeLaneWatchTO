/* Each time the map tab is shown: re-measures the map (it was display:none), and while there are no live
 * reports to fit the view to, frames the lanes at risk until the visitor moves the map themselves.
 * Ported from showTab() in site/js/router.js and frameAtRisk() in site/js/map/view.js.
 */
import { useEffect } from 'react'
import { AT_RISK_BOUNDS } from '../../constants/map'
import { isWide } from '../../utils/media'
import { useMap } from './mapContext'

type FrameAtRiskProps = {
  /** The map tab is showing. */
  active: boolean
  /** Live reports are on; they frame the map themselves. */
  live: boolean
}

export function FrameAtRisk({ active, live }: FrameAtRiskProps) {
  const map = useMap()
  useEffect(() => {
    if (!active) return
    const frame = requestAnimationFrame(() => {
      map.invalidateSize()
      if (live || map.userMoved) return
      const wide = isWide() // phones: keep the lanes clear of the chips and the peeking sheet
      map.fitBounds(AT_RISK_BOUNDS, {
        paddingTopLeft: wide ? [60, 60] : [20, 70],
        paddingBottomRight: wide ? [60, 60] : [20, 90],
      })
    })
    return () => cancelAnimationFrame(frame)
  }, [map, active, live])
  return null
}
