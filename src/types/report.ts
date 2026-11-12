/* A crew report read from Bluesky (built by toItem() in site/js/shared/core.js). */
import type { LatLng } from './geo'

export type ReportStatus = 'active' | 'upcoming' | 'pending' | 'cleared' | 'expired'

export interface ReportAuthor {
  did: string
  handle: string
  avatar?: string
}

export interface ReportMedia {
  images: { thumb: string; full?: string; alt?: string }[]
  videos: { thumb?: string; url: string; alt?: string }[]
  links: { uri: string; title?: string }[]
}

export interface Report {
  id: string
  kind: 'sighting' | 'live'
  url: string
  text: string
  author: ReportAuthor
  created: Date
  /** The "When:" time in the post, or when it was posted. */
  when: Date
  where: string | null
  heading: string | null
  what: string | null
  coords: LatLng | null
  /** The location was geocoded from a street address, so it may be off. */
  approx: boolean
  media: ReportMedia
  verified: boolean
  verifiedBy: string[]
  notes: { by: string; text: string }[]
  cleared: boolean
}

export interface TrustedSource {
  handle: string
  /** Bluesky's permanent account id. Missing if the profile couldn't be looked up. */
  did?: string
  avatar?: string
}
