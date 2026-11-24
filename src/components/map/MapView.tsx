/* Puts a VectorMap on the page. The map draws itself (it's redrawn every frame while dragging, which
 * React shouldn't do); React only creates it, destroys it, and shares it with the children through
 * context. Children render once the map exists:
 *
 *   <MapView id="map-view" center={…} zoom={12} label="Map">
 *     <CameraLayer cameras={cams} />     ← uses useMap()
 *   </MapView>
 *
 * The options are read once, when the map is created. Change the view with the map's own methods.
 */
import { useCallback, useRef, useState, type ReactNode } from 'react'
import { BASEMAP_BASE, BASEMAP_VERSION } from '../../constants/map'
import { loadBasemap, VectorMap } from '../../lib/vector-map'
import type { LatLng } from '../../types/geo'
import { MapContext } from './mapContext'

type MapViewProps = {
  id?: string
  className?: string
  center: LatLng
  zoom: number
  /** Accessible name for the map. */
  label: string
  /** Show the ◎ "show my location" button. */
  locate?: boolean
  /** Overlay layers to create up front, bottom to top, so they draw in this order whatever fills first. */
  layers?: readonly string[]
  /** Hands the map to the parent once it exists (and null when it goes away), for code outside <MapView>.
   * Read once, like the other options: pass a stable function such as a state setter. */
  onMapChange?: (map: VectorMap | null) => void
  children?: ReactNode
}

export function MapView({ id, className, center, zoom, label, locate, layers, onMapChange, children }: MapViewProps) {
  const [map, setMap] = useState<VectorMap | null>(null)
  const initial = useRef({ center, zoom, label, locate, layers, onMapChange })

  // A ref callback with a cleanup (React 19): runs when the element mounts and unmounts. StrictMode
  // runs it twice in development, which destroy() makes safe.
  const attach = useCallback((el: HTMLDivElement) => {
    const o = initial.current
    loadBasemap(BASEMAP_BASE, BASEMAP_VERSION) // once per page; later maps reuse it
    const m = new VectorMap(el, { center: o.center, zoom: o.zoom, label: o.label, locate: o.locate })
    o.layers?.forEach((name) => m.layer(name))
    setMap(m)
    o.onMapChange?.(m)
    return () => {
      m.destroy()
      setMap(null)
      o.onMapChange?.(null)
    }
  }, [])

  return (
    <>
      <div id={id} className={className} ref={attach} />
      {map && <MapContext value={map}>{children}</MapContext>}
    </>
  )
}
