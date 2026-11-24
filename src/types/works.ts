/* Removal work (City permits + config ACTIVE_WORKS), lanes already removed (config REMOVED_LANES) and other
 * City work on the at-risk streets. */
import type { LatLng } from './geo'

export type WorkStatus = 'active' | 'planned' | 'ended'

export interface Work {
  id: string
  street: string
  from: string
  to: string
  title: string
  /** 'YYYY-MM-DD' for hand-entered work, an ISO timestamp for City permits. */
  start: string
  end: string
  details?: string
  /** Hand-entered: the news link. City permit: the permit link. */
  source?: string
  /** A news link added to a City permit by a matching ACTIVE_WORKS entry. */
  news?: string
  /** The City permit number, when it came from the City's road-restriction permits. */
  permit?: string
  contractor?: string | null
  status: WorkStatus
  latlngs: LatLng[]
}

/** Removal work before it's placed on the map: a City permit from the Worker, or an ACTIVE_WORKS entry. */
export type RawWork = Omit<Work, 'status' | 'latlngs' | 'title'> & {
  title?: string
  /** The Worker's own status; worked out again from the dates when placed. */
  status?: string
  latlngs?: LatLng[]
}

export interface CityWork {
  id: string
  title: string
  details?: string
  contractor?: string | null
  start?: string
  end?: string
  source?: string
  latlngs: LatLng[]
}

/** A bike lane already taken out (config REMOVED_LANES), placed on the map. */
export interface RemovedLane {
  id: string
  title: string
  /** 'Late October 2026' */
  when: string
  details?: string
  /** The news link. */
  source?: string
  latlngs: LatLng[]
}
