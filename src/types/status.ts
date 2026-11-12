/* GET /api/status from the Cloudflare Worker (worker/index.js): what its timers last saved. */
import type { Report, TrustedSource } from './report'
import type { CityWork, RawWork } from './works'

/** A report as JSON: its dates are strings. */
export type RawReport = Omit<Report, 'created' | 'when'> & { created: string; when: string }

export interface StatusPart<T> {
  /** When the job last ran (ISO). */
  checked: string
  /** When the data last changed (ISO). */
  changed?: string
  data: T | null
}

export interface Status {
  bluesky?: StatusPart<{ items: RawReport[]; trustedSources: TrustedSource[]; searchFailed?: boolean }>
  permits?: StatusPart<{ works: RawWork[]; cityWork?: CityWork[]; review?: unknown[] }>
  /** The last failure per job, if any. */
  errors?: Record<string, string>
}
