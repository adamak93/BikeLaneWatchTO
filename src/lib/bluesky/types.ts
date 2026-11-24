/* The parts of Bluesky's public API responses (app.bsky.*) that the site reads. Bluesky sends more; only
 * what's used is typed here. Reference: https://docs.bsky.app/docs/api/app-bsky-feed-search-posts
 */

export interface BskyAuthor {
  did: string
  handle: string
  displayName?: string
  avatar?: string
  /** Self-labels. '!no-unauthenticated' means "don't show my posts to logged-out viewers". */
  labels?: { val: string }[]
}

/** Rich-text annotations on a post's text: hashtags, links, mentions. */
export interface Facet {
  features?: { $type: string; tag?: string; uri?: string }[]
}

/** What the author wrote (app.bsky.feed.post). */
export interface PostRecord {
  text?: string
  createdAt?: string
  facets?: Facet[]
  /** Hashtags added outside the text. */
  tags?: string[]
}

/** An embed as the API returns it (a "view"): images, a video, a link card, or a quoted post. */
export interface Embed {
  $type?: string
  /** app.bsky.embed.images#view */
  images?: { thumb: string; fullsize?: string; alt?: string }[]
  /** app.bsky.embed.video#view */
  thumbnail?: string
  alt?: string
  /** app.bsky.embed.external#view */
  external?: { uri?: string; title?: string }
  /** app.bsky.embed.recordWithMedia#view: the media part */
  media?: Embed
  /** app.bsky.embed.record#view: the quoted post. app.bsky.embed.recordWithMedia#view: a record#view, whose
   * own `record` is the quoted post. */
  record?: QuotedPost & { record?: QuotedPost }
}

/**
 * A post: a full post view (from search or a feed), or a quoted post inside an embed. The two differ a
 * little: a full post has `record` and `embed`; a quoted one has `value` and `embeds`.
 */
export interface BskyPost {
  uri: string
  author: BskyAuthor
  indexedAt?: string
  record?: PostRecord
  embed?: Embed
  value?: PostRecord
  embeds?: Embed[]
}

/** A quoted post ($type app.bsky.embed.record#viewRecord when it could be loaded). */
export interface QuotedPost extends BskyPost {
  $type?: string
}
