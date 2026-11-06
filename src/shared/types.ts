/* The shapes of the data everything agrees on: the Worker writes them into /api/status, the site
 * reads them, and the tests build them. Change a shape here and TypeScript shows every place that
 * has to change with it.
 */

/** [latitude, longitude] */
export type LatLng = [number, number];

// ───────── Bluesky (the parts of the public API we read) ─────────

export interface BskyAuthor {
  did?: string;
  handle: string;
  avatar?: string;
  labels?: { val: string }[];
}

export interface BskyFacet {
  features?: { $type: string; tag?: string; uri?: string }[];
}

export interface BskyRecord {
  text?: string;
  createdAt?: string;
  facets?: BskyFacet[];
  tags?: string[];
}

/** An embed as the API returns it ("…#view" types). Only the fields we read are listed. */
export interface BskyEmbed {
  $type?: string;
  images?: { thumb: string; fullsize: string; alt?: string }[];
  thumbnail?: string;
  alt?: string;
  external?: { uri?: string; title?: string };
  media?: BskyEmbed;
  record?: BskyEmbedRecord & { record?: BskyEmbedRecord };
}

/** A quoted post inside an embed. */
export interface BskyEmbedRecord {
  $type?: string;
  uri: string;
  author: BskyAuthor;
  value?: BskyRecord;
  embeds?: BskyEmbed[];
}

export interface BskyPost {
  uri: string;
  author: BskyAuthor;
  record?: BskyRecord;
  /** Quoted posts carry their record here instead of in `record`. */
  value?: BskyRecord;
  embed?: BskyEmbed;
  embeds?: BskyEmbed[];
  indexedAt?: string;
}

// ───────── Crew reports ─────────

export interface Media {
  images: { thumb: string; full: string; alt?: string }[];
  videos: { thumb?: string; url: string; alt?: string }[];
  links: { uri: string; title?: string }[];
}

/** A livestream we can embed in the page, or only link to. Parked: no part of the site shows them yet. */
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

/** One crew report: a public Bluesky post with the hashtag, and what trusted sources said about it. */
export interface Report {
  /** The post's at:// URI */
  id: string;
  kind: 'sighting' | 'live';
  stream: Stream | null;
  /** The post on bsky.app */
  url: string;
  text: string;
  author: BskyAuthor;
  created: Date;
  /** The "When:" in the post, or when it was posted */
  when: Date;
  where: string | null;
  heading: string | null;
  what: string | null;
  coords: LatLng | null;
  /** True when only the street could be found, not the intersection */
  approx: boolean;
  media: Media;
  verified: boolean;
  verifiedBy: string[];
  notes: Note[];
  cleared: boolean;
}

/** A report as JSON (from /api/status): dates are ISO strings. */
export type ReportJson = Omit<Report, 'created' | 'when'> & { created: string; when: string };

export interface TrustedSource {
  handle: string;
  did?: string;
  avatar?: string;
}

// ───────── City of Toronto permits (src/worker/permits.ts) ─────────

/** One road-restriction permit on an at-risk street. Dates are ISO strings. */
export interface Permit {
  id: string;
  permit: string;
  street: string;
  from: string | null;
  to: string | null;
  title: string;
  details: string;
  contractor: string | null;
  impact: string | null;
  start: string | null;
  end: string | null;
  latlngs: LatLng[];
  source: string;
}

export type PermitStatus = 'active' | 'planned' | 'ended';

/** A permit the Worker classified as bike lane removal work. */
export interface RemovalPermit extends Permit {
  status: PermitStatus;
  firstSeen?: string;
}

// ───────── /api/status (src/worker/index.ts) ─────────

/** One saved job result. `checked`: when the Worker last looked. `changed`: when the data last changed. */
export interface Saved<T> {
  checked: string;
  changed: string;
  data: T;
}

export interface BlueskyData {
  items: ReportJson[];
  trustedSources: TrustedSource[];
  searchFailed: boolean;
}

export interface PermitsData {
  works: RemovalPermit[];
  review: Permit[];
  cityWork: Permit[];
}

export interface StatusPayload {
  v: 1;
  generated: string;
  bluesky: Saved<BlueskyData> | null;
  permits: Saved<PermitsData> | null;
  errors: Record<string, { at: string; message: string }>;
}
