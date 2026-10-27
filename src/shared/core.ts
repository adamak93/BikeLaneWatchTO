// Pure logic shared by the app and the Worker: Bluesky post → report, Toronto time, link safety.
// No DOM, no network. Port of v1's site/core.js.
import type { Author, LatLng, Media, Note, Report, Source, Stream } from './types.ts';

export const TZ = 'America/Toronto';
/** Anything outside this box isn't Toronto. */
export const BOX = { s: 43.55, n: 43.9, w: -79.7, e: -79.05 };

const ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};
/** For the few places that build HTML strings (map popups). React escapes everything else. */
export const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ESCAPES[c] ?? c);

/** The URL if it's http(s), else null. Every outside link goes through this. */
export function safeUrl(u: string | null | undefined): string | null {
  try {
    const x = new URL(u ?? '');
    return /^https?:$/.test(x.protocol) ? x.href : null;
  } catch {
    return null;
  }
}

// ───────── Time (Toronto) ─────────

/** Toronto's offset from UTC at that moment, in minutes (−240 in summer, −300 in winter). */
export function tzOffsetMin(date: Date): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: TZ,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).formatToParts(date);
  const p = Object.fromEntries(parts.map((x) => [x.type, x.value]));
  const asUtc = Date.UTC(+p.year!, +p.month! - 1, +p.day!, +p.hour!, +p.minute!);
  return Math.round((asUtc - date.getTime()) / 60000);
}

/** "2026-10-14", "07:30" in Toronto → the exact moment. */
export function torontoToDate(ymd: string, hm: string): Date {
  const [y = 0, m = 1, d = 1] = ymd.split('-').map(Number);
  const [h = 0, mi = 0] = hm.split(':').map(Number);
  const guess = Date.UTC(y, m - 1, d, h, mi);
  let t = guess - tzOffsetMin(new Date(guess)) * 60000;
  t = guess - tzOffsetMin(new Date(t)) * 60000;
  return new Date(t);
}

/** The value for an <input type="datetime-local">, in Toronto time: "2026-10-14T07:30". */
export const toLocalInput = (date: Date) =>
  new Date(date.getTime() + tzOffsetMin(date) * 60000).toISOString().slice(0, 16);

/** Today's date in Toronto: "2026-10-14". */
export const todayToronto = (now = new Date()) => toLocalInput(now).slice(0, 10);

export const fmtDate = (d: Date) =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ,
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(d);

export const fmtTime = (d: Date) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: TZ, hour: 'numeric', minute: '2-digit' }).format(d);

/** A 'YYYY-MM-DD' day (taken as noon in Toronto) or an ISO timestamp → Date. */
export const dayOf = (v: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(v) ? torontoToDate(v, '12:00') : new Date(v);

export const fmtDay = (v: string | null | undefined) =>
  v
    ? new Intl.DateTimeFormat('en-CA', {
        timeZone: TZ,
        weekday: 'short',
        month: 'short',
        day: 'numeric',
      }).format(dayOf(v))
    : '';

export function relTime(d: Date, now = Date.now()): string {
  const diff = (d.getTime() - now) / 60000;
  const rtf = new Intl.RelativeTimeFormat('en', { numeric: 'auto', style: 'short' });
  const a = Math.abs(diff);
  if (a < 1) return 'just now';
  if (a < 60) return rtf.format(Math.round(diff), 'minute');
  if (a < 60 * 36) return rtf.format(Math.round(diff / 60), 'hour');
  return rtf.format(Math.round(diff / 1440), 'day');
}

// ───────── Bluesky's API shapes (only the parts we read) ─────────

export interface BskyRecord {
  $type?: string;
  text?: string;
  createdAt?: string;
  facets?: { features?: { $type: string; tag?: string; uri?: string }[] }[];
  tags?: string[];
}

export interface BskyEmbed {
  $type?: string;
  images?: { thumb: string; fullsize?: string; alt?: string }[];
  thumbnail?: string;
  alt?: string;
  external?: { uri?: string; title?: string };
  media?: BskyEmbed;
  /** A quoted post. In recordWithMedia embeds, the quoted post is one level deeper (`.record`). */
  record?: BskyPost & { record?: BskyPost | BskyRecord };
}

export interface BskyPost {
  $type?: string;
  uri: string;
  cid?: string;
  author: Author & { labels?: { val: string }[] };
  record?: BskyRecord;
  /** Quoted posts carry their record here instead. */
  value?: BskyRecord;
  embed?: BskyEmbed;
  embeds?: BskyEmbed[];
  indexedAt?: string;
}

export const recOf = (p: BskyPost): BskyRecord => p.record ?? p.value ?? {};

/** Accounts that asked not to be shown to logged-out viewers. */
export const optedOut = (a: BskyPost['author'] | undefined) =>
  (a?.labels ?? []).some((l) => l.val === '!no-unauthenticated');

export function tagsOf(p: BskyPost): Set<string> {
  const rec = recOf(p);
  const fromFacets = (rec.facets ?? [])
    .flatMap((x) => x.features ?? [])
    .filter((x) => x.$type === 'app.bsky.richtext.facet#tag' && x.tag)
    .map((x) => x.tag!.toLowerCase());
  return new Set([...fromFacets, ...(rec.tags ?? []).map((t) => t.toLowerCase())]);
}

/** Exact hashtag match: #TOBikeLaneWatch, not #TOBikeLaneWatchers. */
export const hasTag = (p: BskyPost, tag: string) =>
  tagsOf(p).has(tag) || new RegExp(`#${tag}(?![\\w])`, 'i').test(recOf(p).text ?? '');

export function quotedRecord(embed: BskyEmbed | undefined): BskyPost | null {
  if (!embed) return null;
  const r =
    embed.$type === 'app.bsky.embed.record#view'
      ? embed.record
      : embed.$type === 'app.bsky.embed.recordWithMedia#view'
        ? (embed.record?.record as BskyPost | undefined)
        : null;
  return r && r.$type === 'app.bsky.embed.record#viewRecord' ? r : null;
}

export const postUrl = (p: BskyPost) =>
  `https://bsky.app/profile/${p.author.handle || p.author.did}/post/${p.uri.split('/').pop()}`;

export function collectMedia(embed: BskyEmbed | undefined, out: Media, url: string): Media {
  if (!embed) return out;
  const t = embed.$type ?? '';
  if (t.startsWith('app.bsky.embed.images')) {
    for (const i of embed.images ?? [])
      out.images.push({ thumb: i.thumb, full: i.fullsize, alt: i.alt });
  } else if (t.startsWith('app.bsky.embed.video')) {
    out.videos.push({ thumb: embed.thumbnail, url, alt: embed.alt });
  } else if (t.startsWith('app.bsky.embed.external')) {
    if (embed.external?.uri)
      out.links.push({ uri: embed.external.uri, title: embed.external.title });
  } else if (t.startsWith('app.bsky.embed.recordWithMedia')) {
    collectMedia(embed.media, out, url);
  }
  return out;
}

/** Full URLs from link facets. Bluesky's composer shortens long links in the visible text. */
export const facetLinks = (rec: BskyRecord) =>
  (rec.facets ?? [])
    .flatMap((f) => f.features ?? [])
    .filter((f) => f.$type === 'app.bsky.richtext.facet#link' && f.uri)
    .map((f) => ({ uri: f.uri! }));

export interface Fields {
  where: string | null;
  heading: string | null;
  what: string | null;
  when?: Date;
  coords?: LatLng;
}

/** Reads the "Where:", "Heading:", "When:" and "GPS:" lines the report form writes. */
export function parseFields(text: string): Fields {
  const line = (k: string) => {
    const m = text.match(
      new RegExp(
        `(?:^|\\n)[^\\S\\n]*\\W{0,3}[^\\S\\n]*(?:${k})[^\\S\\n]*[:\\-–][^\\S\\n]*(.+)`,
        'i',
      ),
    );
    return m?.[1] ? m[1].trim() : null;
  };
  const what = line('what') ?? text.match(/🚧\s*([^#\n]+)/)?.[1] ?? null;
  const out: Fields = {
    where: line('where|location'),
    heading: line('heading to|heading|direction|next'),
    what: what ? what.trim() : null,
  };
  const m = line('when|time|date')?.match(/(\d{4}-\d{2}-\d{2})[ T](\d{1,2}:\d{2})/);
  if (m?.[1] && m[2]) out.when = torontoToDate(m[1], m[2].padStart(5, '0'));
  const g =
    text.match(/(-?\d{1,2}\.\d{3,})\s*,\s*(-?\d{1,3}\.\d{3,})/) ??
    text.match(/map=\d+\/(-?\d+\.\d+)\/(-?\d+\.\d+)/) ??
    text.match(/mlat=(-?\d+\.\d+)&mlon=(-?\d+\.\d+)/);
  if (g) {
    const lat = Number(g[1]);
    const lng = Number(g[2]);
    if (lat >= BOX.s && lat <= BOX.n && lng >= BOX.w && lng <= BOX.e) out.coords = [lat, lng];
  }
  return out;
}

// ───────── Livestreams (parsed but not shown: the feature is parked) ─────────

const LINK_HOSTS: Record<string, string> = {
  'youtube.com': 'YouTube',
  'instagram.com': 'Instagram',
  'tiktok.com': 'TikTok',
  'facebook.com': 'Facebook',
  'fb.watch': 'Facebook',
  'x.com': 'X',
  'twitter.com': 'X',
  'periscope.tv': 'Periscope',
};

/** What we could embed vs. link out to. `parent` is the site's hostname (Twitch requires it). */
export function streamInfo(url: string, parent = 'localhost'): Stream | null {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  const h = u.hostname.replace(/^(www|m)\./, '');
  let id: string | null | undefined;
  if (h === 'youtu.be') id = u.pathname.slice(1, 12);
  else if (h.endsWith('youtube.com')) {
    id = u.searchParams.get('v') ?? u.pathname.match(/^\/(?:live|embed|shorts)\/([\w-]{11})/)?.[1];
  }
  if (id && /^[\w-]{11}$/.test(id)) {
    return {
      kind: 'embed',
      host: 'YouTube',
      url,
      embed: `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&playsinline=1`,
      thumb: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
    };
  }
  const ch = u.pathname.split('/')[1] ?? '';
  if (h === 'twitch.tv' && /^\w{3,25}$/.test(ch) && !['videos', 'directory', 'p'].includes(ch)) {
    return {
      kind: 'embed',
      host: 'Twitch',
      url,
      embed: `https://player.twitch.tv/?channel=${ch}&parent=${parent}&autoplay=true`,
      thumb: `https://static-cdn.jtvnw.net/previews-ttv/live_user_${ch.toLowerCase()}-640x360.jpg`,
    };
  }
  if (h === 'kick.com' && /^[\w-]{3,25}$/.test(ch)) {
    return { kind: 'embed', host: 'Kick', url, embed: `https://player.kick.com/${ch}` };
  }
  const host = LINK_HOSTS[h];
  return host ? { kind: 'link', host, url } : null;
}

export const isLivePost = (text: string) => /🔴|(^|\n)\W{0,3}\s*live\s*:|#live\b/i.test(text);

export function pickStream(media: Media, url: string, parent?: string): Stream | null {
  const infos = media.links.map((l) => streamInfo(l.uri, parent)).filter((s) => s !== null);
  const s = infos.find((i) => i.kind === 'embed') ?? infos[0];
  if (s) return s;
  if (media.videos.length)
    return { kind: 'link', host: 'Bluesky video', url, thumb: media.videos[0]!.thumb };
  return null;
}

// ───────── Post → report ─────────

export interface Verification {
  verifiedBy?: string[];
  notes?: Note[];
  cleared?: boolean;
  /** For a trusted source's own report that quotes the original (news, video). */
  evidence?: BskyPost | null;
}

export function toItem(
  post: BskyPost,
  { verifiedBy = [], notes = [], cleared = false, evidence = null }: Verification = {},
): Report {
  const rec = recOf(post);
  const text = rec.text ?? '';
  const url = postUrl(post);
  let f = parseFields(text);
  if (!f.where && evidence) {
    const own = Object.fromEntries(Object.entries(f).filter(([, v]) => v));
    f = { ...parseFields(recOf(evidence).text ?? ''), ...own };
  }
  const media = collectMedia(post.embed, { images: [], videos: [], links: [] }, url);
  facetLinks(rec).forEach((l) => media.links.push(l));
  if (evidence) {
    (evidence.embeds ?? []).forEach((e) => collectMedia(e, media, postUrl(evidence)));
    media.links.push({ uri: postUrl(evidence), title: `Evidence: @${evidence.author.handle}` });
  }
  const seen = new Set<string>();
  media.links = media.links.flatMap((l) => {
    const u = safeUrl(l.uri);
    if (!u || seen.has(u) || u === url) return [];
    seen.add(u);
    return [{ ...l, uri: u }];
  });
  const created = new Date(rec.createdAt ?? post.indexedAt ?? 0).toISOString();
  const stream = isLivePost(text) ? pickStream(media, url) : null;
  const { did, handle, displayName, avatar } = post.author;
  const sources: Source[] = verifiedBy.length
    ? verifiedBy.map((h) => ({ kind: 'trusted-bluesky', label: `@${h}`, url, asOf: created }))
    : [{ kind: 'community', label: `@${handle}`, url, asOf: created }];
  return {
    id: post.uri,
    kind: stream ? 'live' : 'sighting',
    stream,
    url,
    text,
    author: { did, handle, displayName, avatar },
    created,
    when: f.when?.toISOString() ?? created,
    where: f.where,
    heading: f.heading,
    what: f.what,
    coords: f.coords ?? null,
    approx: false,
    media,
    verifiedBy,
    notes,
    cleared,
    sources,
  };
}
