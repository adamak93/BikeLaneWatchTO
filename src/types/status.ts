/* GET /api/status from the Cloudflare Worker (worker/index.js): what its timers last saved. */
import type { AccountEvent } from '../lib/bluesky/events'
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
  /** The site account's atmo.rsvp events (src/lib/bluesky/events.ts). */
  events?: StatusPart<{ items: AccountEvent[] }>
  permits?: StatusPart<{ works: RawWork[]; cityWork?: CityWork[]; review?: unknown[] }>
  /** The last failure per job, if any. */
  errors?: Record<string, string>
}
