/* Regular City work on the at-risk streets (water mains, repaving…), from the City's road permits, found by
 * the Worker. Shown with or without live reports, so people who see a closed lane can check what it is.
 * Ported from startCityWork() in site/js/map/city-work.js.
 */
import { useState } from 'react'
import { DEMO } from '../constants/mode'
import { demoCityWork } from '../services/demo'
import { fresh, loadStatus } from '../services/status'
import type { CityWork } from '../types/works'
import { usePolling } from './usePolling'

const ended = (w: CityWork) => !!w.end && Date.parse(w.end) < Date.now()

export function useCityWork(): CityWork[] {
  const [list, setList] = useState<CityWork[]>([])
  usePolling(async () => {
    let next: CityWork[] | null = null
    if (DEMO) next = demoCityWork()
    else {
      const permits = (await loadStatus())?.permits
      if (fresh(permits, 120)) next = permits.data.cityWork || []
    }
    if (next) setList(next.filter((w) => w.latlngs?.length && !ended(w))) // no Worker, or it's behind: keep what's shown
  }, 10 * 60e3)
  return list
}
