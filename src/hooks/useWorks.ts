import { useEffect, useState } from 'react'
import { CONFIG } from '../constants/config'
import { placeWorks } from '../services/works'
import type { RawWork, Work } from '../types/works'

/** Removal work placed on the map: City permits (once loaded) plus CONFIG.ACTIVE_WORKS. Empty when not `enabled`. */
export function useWorks(permits: RawWork[] | null, enabled: boolean): Work[] {
  const [works, setWorks] = useState<Work[]>([])
  useEffect(() => {
    if (!enabled) return
    let current = true // fresh permits can arrive while the last ones are still being placed
    placeWorks(permits ?? [], CONFIG.ACTIVE_WORKS).then((w) => { if (current) setWorks(w) })
    return () => { current = false }
  }, [permits, enabled])
  return works
}
