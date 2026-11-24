import { useEffect, useState } from 'react'
import { CONFIG } from '../constants/config'
import { placeRemoved } from '../services/removed'
import type { RemovedLane } from '../types/works'

/** Bike lanes already taken out (CONFIG.REMOVED_LANES), placed on the map. Shown with or without live reports. */
export function useRemoved(): RemovedLane[] {
  const [removed, setRemoved] = useState<RemovedLane[]>([])
  useEffect(() => {
    let current = true
    placeRemoved(CONFIG.REMOVED_LANES).then((r) => { if (current) setRemoved(r) })
    return () => { current = false }
  }, [])
  return removed
}
