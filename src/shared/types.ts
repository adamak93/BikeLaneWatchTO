// The shapes the Worker, the app and the demo data all agree on. Everything here is plain JSON
// (dates are ISO strings), because the Worker sends it to the app through /api/status.

export type LatLng = [lat: number, lng: number];

// ───────── Sources: where every claim on the site comes from ─────────

/**
 * The four sources of truth, plus community reports (anyone posting the hashtag), which are
 * always shown as unverified. See "Accuracy" in docs/rewrite-plan.md.
 */
export type SourceKind = 'city-permit' | 'mto' | 'organizers' | 'trusted-bluesky' | 'community';

export interface Source {
  kind: SourceKind;
  /** Who or what said it, e.g. "City permit Tor-RD032026-228" or "@cycletoronto.bsky.social". */
  label: string;
  /** Where to read it for yourself. */
  url: string | null;
  /** When the source made the claim (ISO date or date-time). */
  asOf: string;
  /** When we last checked the source (ISO). Only for sources read automatically. */
  checked?: string;
  /** The period the source says the work runs for (ISO date or date-time). Works only. */
  start?: string | null;
  end?: string | null;
  /** A City permit that has disappeared from the City's feed. */
  dropped?: boolean;
}

// ───────── Crew reports (Bluesky posts) ─────────

export interface Author {
  did: string;
  handle: string;
  displayName?: string;
  avatar?: string;
}

export interface Media {
  images: { thumb: string; full?: string; alt?: string }[];
  videos: { thumb?: string; url: string; alt?: string }[];
  links: { uri: string; title?: string }[];
}

export interface Stream {
  kind: 'embed' | 'link';
  host: string;
  url: string;
  embed?: string;
  thumb?: string;
}

export interface Note {
  by: string;
  text: string;
}

export interface Report {
  /** The post's at:// URI. */
  id: string;
  /** Livestream posts are parsed but not shown (the feature is parked). */
  kind: 'sighting' | 'live';
  stream: Stream | null;
  url: string;
  text: string;
  author: Author;
  created: string;
  /** When the crew was seen (the post's "When:" line), else when it was posted. */
  when: string;
  where: string | null;
  heading: string | null;
  what: string | null;
  coords: LatLng | null;
  /** Coordinates guessed from only one street name. */
  approx: boolean;
  media: Media;
  verifiedBy: string[];
  notes: Note[];
  cleared: boolean;
  sources: Source[];
}

export interface TrustedSource {
  handle: string;
  did?: string;
  avatar?: string;
}

// ───────── Removal work on a stretch of street ─────────

export interface Work {
  id: string;
  street: string;
  from: string | null;
  to: string | null;
  title: string;
  details: string;
  /** Points along the street, when known. Hand-entered works are placed from the street names. */
  latlngs: LatLng[];
  /** At least one; several when a City permit and a hand-entered entry describe the same stretch. */
  sources: Source[];
  permit?: { id: string; contractor: string | null; impact: string | null };
}

// ───────── /api/status ─────────

export interface Saved<T> {
  /** When the Worker last ran this job (ISO). */
  checked: string;
  /** When the data last changed (ISO). */
  changed: string;
  data: T;
}

export interface BlueskyData {
  items: Report[];
  trustedSources: TrustedSource[];
  searchFailed: boolean;
}

export interface PermitsData {
  works: Work[];
  /** Other high-impact permits on the Bill 212 streets, for a person to check. */
  review: Work[];
}

export interface StatusPayload {
  v: 2;
  generated: string;
  bluesky: Saved<BlueskyData> | null;
  permits: Saved<PermitsData> | null;
  errors: Partial<Record<'bluesky' | 'permits', { at: string; message: string }>>;
}
