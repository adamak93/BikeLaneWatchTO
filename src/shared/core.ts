/* Pure logic shared by the site, the Worker and the tests. No DOM, no network:
 * Bluesky post → crew report, Toronto time, and link safety.
 */
import type {
  BskyAuthor,
  BskyEmbed,
  BskyEmbedRecord,
  BskyPost,
  BskyRecord,
  LatLng,
  Media,
  Note,
  Report,
  Stream,
} from './types.ts';

export const TZ = 'America/Toronto';
/** Anything outside this box isn't Toronto. */
export const BOX = { s: 43.55, n: 43.9, w: -79.7, e: -79.05 };
// Twitch embeds must name the page they're on. The Worker has no location, so it uses localhost.
const PARENT =
  (globalThis as { location?: { hostname?: string } }).location?.hostname || 'localhost';

/** Escapes text for HTML. Only the map's popups build HTML; React escapes everything else itself. */
export const esc = (s: unknown) =>
  String(s ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!,
  );

/** The URL if it's http(s), otherwise null. Use it on every link that came from outside. */
export const safeUrl = (u: string | null | undefined) => {
  try {
    const x = new URL(u ?? '');
    return /^https?:$/.test(x.protocol) ? x.href : null;
  } catch {
    return null;
  }
};

// ───────── Time (Toronto) ─────────

/** Toronto's offset from UTC at that moment, in minutes (-240 in summer, -300 in winter). */
export function tzOffsetMin(date: Date) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone: TZ,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    })
      .formatToParts(date)
      .map((x) => [x.type, x.value]),
  );
  return Math.round(
    (Date.UTC(+p.year!, +p.month! - 1, +p.day!, +p.hour!, +p.minute!) - date.getTime()) / 60000,
  );
}

/** '2026-10-14', '07:30' in Toronto → the right moment, whatever the visitor's own time zone. */
export function torontoToDate(ymd: string, hm: string) {
  const [y = 0, m = 1, d = 1] = ymd.split('-').map(Number);
  const [h = 0, mi = 0] = hm.split(':').map(Number);
  const guess = Date.UTC(y, m - 1, d, h, mi);
  let t = guess - tzOffsetMin(new Date(guess)) * 60000;
  t = guess - tzOffsetMin(new Date(t)) * 60000; // again, in case the first guess crossed a DST change
  return new Date(t);
}

/** The Toronto time as 'YYYY-MM-DDTHH:MM', the format <input type="datetime-local"> wants. */
export const toLocalInput = (date: Date) =>
  new Date(date.getTime() + tzOffsetMin(date) * 60000).toISOString().slice(0, 16);

/** "Wed, Oct 14, 7:30 a.m." */
export const fmtDate = (d: Date) =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ,
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(d);

/** "5 min. ago", "in 3 hr.", "yesterday" */
export function relTime(d: Date, now = Date.now()) {
  const diff = (d.getTime() - now) / 60000;
  const rtf = new Intl.RelativeTimeFormat('en', { numeric: 'auto', style: 'short' });
  const a = Math.abs(diff);
  if (a < 1) return 'just now';
  if (a < 60) return rtf.format(Math.round(diff), 'minute');
  if (a < 60 * 36) return rtf.format(Math.round(diff / 60), 'hour');
  return rtf.format(Math.round(diff / 1440), 'day');
}

// ───────── Reading Bluesky posts ─────────

type HasRecord = { record?: BskyRecord; value?: BskyRecord };

export const recOf = (p: HasRecord): BskyRecord => p.record || p.value || {};

/** The author asked Bluesky not to show their posts to logged-out viewers. We respect that. */
export const optedOut = (a: BskyAuthor | undefined) =>
  (a?.labels || []).some((l) => l.val === '!no-unauthenticated');

/** Every hashtag on a post, lowercase. */
export function tagsOf(p: HasRecord) {
  const rec = recOf(p);
  const fromFacets = (rec.facets || [])
    .flatMap((x) => x.features || [])
    .filter((x) => x.$type === 'app.bsky.richtext.facet#tag' && x.tag)
    .map((x) => x.tag!.toLowerCase());
  return new Set([...fromFacets, ...(rec.tags || []).map((t) => t.toLowerCase())]);
}

/** Has exactly this tag (not a longer one that starts with it). `tag` is lowercase, without "#". */
export const hasTag = (p: HasRecord, tag: string) =>
  tagsOf(p).has(tag) || new RegExp(`#${tag}(?![\\w])`, 'i').test(recOf(p).text || '');

/** The post this one quotes, if any. */
export function quotedRecord(embed: BskyEmbed | undefined): BskyEmbedRecord | null {
  if (!embed) return null;
  const r =
    embed.$type === 'app.bsky.embed.record#view'
      ? embed.record
      : embed.$type === 'app.bsky.embed.recordWithMedia#view'
        ? embed.record?.record
        : null;
  return r && r.$type === 'app.bsky.embed.record#viewRecord' ? r : null;
}

export const postUrl = (p: { uri: string; author: BskyAuthor }) =>
  `https://bsky.app/profile/${p.author.handle || p.author.did}/post/${p.uri.split('/').pop()}`;

/** Adds a post's photos, videos and link cards to `out`. */
export function collectMedia(embed: BskyEmbed | undefined, out: Media, url: string): Media {
  if (!embed) return out;
  const t = embed.$type || '';
  if (t.startsWith('app.bsky.embed.images'))
    (embed.images || []).forEach((i) =>
      out.images.push({ thumb: i.thumb, full: i.fullsize, alt: i.alt }),
    );
  else if (t.startsWith('app.bsky.embed.video'))
    out.videos.push({ thumb: embed.thumbnail, url, alt: embed.alt });
  else if (t.startsWith('app.bsky.embed.external'))
    out.links.push({ uri: embed.external?.uri ?? '', title: embed.external?.title });
  else if (t.startsWith('app.bsky.embed.recordWithMedia')) collectMedia(embed.media, out, url);
  return out;
}

/** Links in the text. Bluesky shortens long ones in the text itself; the facet has the full URL. */
export const facetLinks = (rec: BskyRecord) =>
  (rec.facets || [])
    .flatMap((f) => f.features || [])
    .filter((f) => f.$type === 'app.bsky.richtext.facet#link' && f.uri)
    .map((f) => ({ uri: f.uri! }));

export interface Fields {
  where: string | null;
  heading: string | null;
  what: string | null;
  when?: Date;
  coords?: LatLng;
}

/** The "Where:", "Heading:", "When:" and "GPS:" lines the report form writes (or people type). */
export function parseFields(text: string): Fields {
  const line = (k: string) => {
    const m = text.match(
      new RegExp(
        `(?:^|\\n)[^\\S\\n]*\\W{0,3}[^\\S\\n]*(?:${k})[^\\S\\n]*[:\\-–][^\\S\\n]*(.+)`,
        'i',
      ),
    );
    return m ? m[1]!.trim() : null;
  };
  const what = line('what') || (text.match(/🚧\s*([^#\n]+)/) || [])[1];
  const out: Fields = {
    where: line('where|location'),
    heading: line('heading to|heading|direction|next'),
    what: what ? what.trim() : null,
  };
  const when = line('when|time|date');
  const m = when && when.match(/(\d{4}-\d{2}-\d{2})[ T](\d{1,2}:\d{2})/);
  if (m) out.when = torontoToDate(m[1]!, m[2]!.padStart(5, '0'));
  const g =
    text.match(/(-?\d{1,2}\.\d{3,})\s*,\s*(-?\d{1,3}\.\d{3,})/) ||
    text.match(/map=\d+\/(-?\d+\.\d+)\/(-?\d+\.\d+)/) ||
    text.match(/mlat=(-?\d+\.\d+)&mlon=(-?\d+\.\d+)/);
  if (g) {
    const lat = +g[1]!;
    const lng = +g[2]!;
    if (lat >= BOX.s && lat <= BOX.n && lng >= BOX.w && lng <= BOX.e) out.coords = [lat, lng];
  }
  return out;
}

// ───────── Livestreams: what we can embed vs. only link to ─────────

export function streamInfo(url: string): Stream | null {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  const h = u.hostname.replace(/^(www|m)\./, '');
  let id: string | null | undefined;
  if (h === 'youtu.be') id = u.pathname.slice(1, 12);
  else if (h.endsWith('youtube.com'))
    id =
      u.searchParams.get('v') ||
      (u.pathname.match(/^\/(?:live|embed|shorts)\/([\w-]{11})/) || [])[1];
  if (id && /^[\w-]{11}$/.test(id)) {
    return {
      kind: 'embed',
      host: 'YouTube',
      url,
      embed: `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&playsinline=1`,
      thumb: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
    };
  }
  const ch = u.pathname.split('/')[1];
  if (
    h === 'twitch.tv' &&
    /^\w{3,25}$/.test(ch || '') &&
    !['videos', 'directory', 'p'].includes(ch!)
  ) {
    return {
      kind: 'embed',
      host: 'Twitch',
      url,
      embed: `https://player.twitch.tv/?channel=${ch}&parent=${PARENT}&autoplay=true`,
      thumb: `https://static-cdn.jtvnw.net/previews-ttv/live_user_${ch!.toLowerCase()}-640x360.jpg`,
    };
  }
  if (h === 'kick.com' && /^[\w-]{3,25}$/.test(ch || ''))
    return { kind: 'embed', host: 'Kick', url, embed: `https://player.kick.com/${ch}` };
  const hosts: Record<string, string> = {
    'youtube.com': 'YouTube',
    'instagram.com': 'Instagram',
    'tiktok.com': 'TikTok',
    'facebook.com': 'Facebook',
    'fb.watch': 'Facebook',
    'x.com': 'X',
    'twitter.com': 'X',
    'periscope.tv': 'Periscope',
  };
  return hosts[h] ? { kind: 'link', host: hosts[h], url } : null;
}

export const isLivePost = (text: string) => /🔴|(^|\n)\W{0,3}\s*live\s*:|#live\b/i.test(text);

function pickStream(media: Media, url: string): Stream | null {
  const infos = media.links.map((l) => streamInfo(l.uri)).filter((s): s is Stream => !!s);
  const s = infos.find((i) => i.kind === 'embed') || infos[0];
  if (s) return s;
  if (media.videos.length)
    return { kind: 'link', host: 'Bluesky video', url, thumb: media.videos[0]!.thumb };
  return null;
}

export interface Verification {
  verifiedBy?: string[];
  notes?: Note[];
  cleared?: boolean;
  /** A post the trusted source quoted as evidence (news, video), when they posted the report themselves. */
  evidence?: BskyEmbedRecord | null;
}

/** One Bluesky post (plus what trusted sources said about it) → one crew report. */
export function toItem(
  post: BskyPost,
  { verifiedBy = [], notes = [], cleared = false, evidence = null }: Verification = {},
): Report {
  const rec = recOf(post);
  const text = rec.text || '';
  const url = postUrl(post);
  let f = parseFields(text);
  if (!f.where && evidence) {
    // The trusted source's own post has no "Where:": take the fields from the post they quoted.
    const own = Object.fromEntries(Object.entries(f).filter(([, v]) => v));
    f = { ...parseFields(recOf(evidence).text || ''), ...own };
  }
  const media = collectMedia(post.embed, { images: [], videos: [], links: [] }, url);
  facetLinks(rec).forEach((l) => media.links.push(l));
  if (evidence) {
    (evidence.embeds || []).forEach((e) => collectMedia(e, media, postUrl(evidence)));
    media.links.push({ uri: postUrl(evidence), title: `Evidence: @${evidence.author.handle}` });
  }
  const seen = new Set<string>();
  media.links = media.links.flatMap((l) => {
    const u = safeUrl(l.uri);
    if (!u || seen.has(u) || u === url) return [];
    seen.add(u);
    return [{ ...l, uri: u }];
  });
  const created = new Date(rec.createdAt || post.indexedAt || 0);
  const stream = isLivePost(text) ? pickStream(media, url) : null;
  return {
    id: post.uri,
    kind: stream ? 'live' : 'sighting',
    stream,
    url,
    text,
    author: post.author,
    created,
    when: f.when || created,
    where: f.where,
    heading: f.heading,
    what: f.what,
    coords: f.coords || null,
    approx: false,
    media,
    verified: verifiedBy.length > 0,
    verifiedBy,
    notes,
    cleared,
  };
}
