import { useLocation } from 'react-router'
import type { Tab } from '../types/tab'

/** Which tab the current path belongs to. /cam/<id> opens a camera over the map, so it's the map tab. */
export function useActiveTab(): Tab {
  const first = useLocation().pathname.split('/')[1]
  if (first === 'map' || first === 'cam') return 'map'
  if (first === 'info') return 'info'
  return 'involved'
}
