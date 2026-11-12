/* City traffic cameras as small blue dots. Drawn only while the "📷 Cameras" toggle is on (336 of them).
 * The popup shows the live image and links to /cam/<id> for a bigger view. Ported from site/js/map/cameras.js.
 */
import { useEffect } from 'react'
import { cameraImageUrl } from '../../../constants/urls'
import type { Camera } from '../../../types/camera'
import { cssVar } from '../../../utils/css'
import { esc } from '../../../utils/html'
import { useMap } from '../mapContext'

export function CameraLayer({ cameras, visible }: { cameras: Camera[]; visible: boolean }) {
  const map = useMap()
  useEffect(() => {
    if (!visible || !cameras.length) return
    const color = cssVar('--cam')
    for (const c of cameras) {
      map.marker('cams', [c.lat, c.lng], { r: 5, fill: color, stroke: color, strokeWidth: 2, fillOpacity: 0.6 })
        .bindTooltip(c.name)
        // A function, so the image URL is current (it changes every minute) when the popup opens.
        .bindPopup(() =>
          `<div class="pop-t">📷 ${esc(c.name)}</div>`
          + `<img class="pop-img" src="${esc(cameraImageUrl(c.id))}" alt="Traffic camera at ${esc(c.name)}">`
          + `<a href="/cam/${c.id}">Open larger →</a>`)
    }
    return () => map.clearLayer('cams')
  }, [map, cameras, visible])
  return null
}
