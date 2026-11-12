/* The map that a <MapView> made, for the components inside it (layers, framing…). */
import { createContext, useContext } from 'react'
import type { VectorMap } from '../../lib/vector-map'

export const MapContext = createContext<VectorMap | null>(null)

/** The VectorMap from the nearest <MapView>. Only works inside one (its children render once the map exists). */
export function useMap(): VectorMap {
  const map = useContext(MapContext)
  if (!map) throw new Error('useMap() must be used inside <MapView>')
  return map
}
