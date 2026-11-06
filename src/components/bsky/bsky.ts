/* Reads crew reports from Bluesky's public, logged-out API. Shared by the site (when the Worker's
 * /api/status is missing or stale) and the Cloudflare Worker (src/worker), which runs it on a timer.
 * No DOM: needs only fetch and URLSearchParams.
 *
 * How verification works (also explained to visitors in content/info/verification.md):
 *   a trusted source reposts a tagged post                 → verified
 *   … quote-posts it with a note                           → verified, note shown
 *   … quote-posts it with #cleared                         → cleared (crew gone)
 *   … quote-posts it with #notverified                     → hidden
 *   … posts their own report with the hashtag              → verified
 */
import type { Config } from '../../config.ts';
import { hasTag as postHasTag, optedOut, quotedRecord, recOf, tagsOf, toItem } from '../../shared/core.ts';
import type { BskyEmbedRecord, BskyPost, Note, Report, TrustedSource } from '../../shared/types.ts';

const BSKY = ['https://api.bsky.app/xrpc', 'https://public.api.bsky.app/xrpc'];

type BskySettings = Pick<
  Config,
  'HASHTAG' | 'TRUSTED_SOURCES' | 'CLEARED_TAG' | 'REJECT_TAG' | 'LOOKBACK_HOURS'
>;

interface FeedItem {
  post: BskyPost;
  reason?: { $type: string };
}

interface Verdict {
  verifiedBy: Set<string>;
  notes: Note[];
  cleared: boolean;
  rejected: boolean;
}

export function createBlueskyReader(C: BskySettings) {
  const TAG = C.HASHTAG.replace(/^#/, '');
  const hasTag = (p: Parameters<typeof postHasTag>[0]) => postHasTag(p, TAG.toLowerCase());

  /** Calls the API, trying the second host if the first fails. */
  async function xrpc<T>(method: string, params: Record<string, string> | [string, string][]) {
    const qs = new URLSearchParams(params).toString();
    let err: unknown;
    for (const base of BSKY) {
      try {
        const r = await fetch(`${base}/${method}?${qs}`);
        if (r.ok) return (await r.json()) as T;
        err = new Error(`${method}: HTTP ${r.status}`);
      } catch (e) {
        err = e;
      }
    }
    throw err;
  }

  /** The trusted sources' profiles (for their avatars and DIDs), or just their handles if that fails. */
  async function resolveTrustedSources(): Promise<TrustedSource[]> {
    if (!C.TRUSTED_SOURCES.length) return [];
    const handles = C.TRUSTED_SOURCES.map((h) => h.replace(/^@/, ''));
    try {
      const d = await xrpc<{ profiles: TrustedSource[] }>(
        'app.bsky.actor.getProfiles',
        handles.map((h): [string, string] => ['actors', h]),
      );
      return d.profiles;
    } catch {
      return handles.map((handle) => ({ handle }));
    }
  }

  // The logged-out API rejects `since`, so page by latest and stop at the cutoff.
  const postTime = (p: BskyPost) => new Date(recOf(p).createdAt || p.indexedAt || 0).getTime();
  async function searchTagged() {
    const cutoff = Date.now() - C.LOOKBACK_HOURS * 3600e3;
    const out: BskyPost[] = [];
    let cursor: string | undefined;
    for (let page = 0; page < 3; page++) {
      const p: Record<string, string> = { q: `#${TAG}`, sort: 'latest', limit: '100' };
      if (cursor) p.cursor = cursor;
      const d = await xrpc<{ posts?: BskyPost[]; cursor?: string }>('app.bsky.feed.searchPosts', p);
      const posts = d.posts || [];
      out.push(...posts.filter((x) => postTime(x) >= cutoff));
      cursor = d.cursor;
      if (!cursor || posts.length < 100 || !posts.every((x) => postTime(x) >= cutoff)) break;
    }
    return out;
  }

  /** What each trusted source reposted, quoted or posted themselves. */
  async function readTrustedFeeds(sources: TrustedSource[]) {
    const verdicts = new Map<string, Verdict>();
    const reposted = new Map<string, BskyPost>();
    const standalone: { post: BskyPost; by: string; evidence: BskyEmbedRecord | null }[] = [];
    const metaUris = new Set<string>(); // the trusted sources' quote-posts about other reports
    const verdict = (uri: string) => {
      if (!verdicts.has(uri))
        verdicts.set(uri, { verifiedBy: new Set(), notes: [], cleared: false, rejected: false });
      return verdicts.get(uri)!;
    };
    const control = new RegExp(`#(${TAG}|${C.CLEARED_TAG}|${C.REJECT_TAG})\\b`, 'gi');

    await Promise.all(
      sources.map(async (m) => {
        let feed: FeedItem[];
        try {
          feed = (
            await xrpc<{ feed: FeedItem[] }>('app.bsky.feed.getAuthorFeed', {
              actor: m.did || m.handle,
              limit: '100',
              filter: 'posts_no_replies',
            })
          ).feed;
        } catch (e) {
          console.warn('Trusted-source feed failed', m.handle, e);
          return;
        }
        for (const item of feed) {
          const p = item.post;
          if (item.reason?.$type === 'app.bsky.feed.defs#reasonRepost') {
            if (hasTag(p)) {
              verdict(p.uri).verifiedBy.add(m.handle);
              reposted.set(p.uri, p);
            }
            continue;
          }
          if (!hasTag(p)) continue;
          const q = quotedRecord(p.embed);
          if (q && hasTag(q)) {
            metaUris.add(p.uri);
            const v = verdict(q.uri);
            const tags = tagsOf(p);
            const note = (recOf(p).text || '').replace(control, '').trim();
            if (tags.has(C.REJECT_TAG.toLowerCase())) {
              v.rejected = true;
              continue;
            }
            if (tags.has(C.CLEARED_TAG.toLowerCase())) v.cleared = true;
            v.verifiedBy.add(m.handle);
            if (note) v.notes.push({ by: m.handle, text: note });
          } else {
            standalone.push({ post: p, by: m.handle, evidence: q });
          }
        }
      }),
    );
    return { verdicts, reposted, standalone, metaUris };
  }

  async function fetchPosts(uris: string[]) {
    const out: BskyPost[] = [];
    for (let i = 0; i < uris.length; i += 25) {
      try {
        const batch = uris.slice(i, i + 25).map((u): [string, string] => ['uris', u]);
        out.push(...(await xrpc<{ posts: BskyPost[] }>('app.bsky.feed.getPosts', batch)).posts);
      } catch (e) {
        console.warn('getPosts failed', e);
      }
    }
    return out;
  }

  /** Every current report, verified or not. `searchFailed`: the hashtag search failed (only verified ones came back). */
  async function loadItems(
    sources: TrustedSource[],
  ): Promise<{ list: Report[]; searchFailed: boolean }> {
    let searchFailed = false;
    const [tagged, feeds] = await Promise.all([
      searchTagged().catch((e) => {
        searchFailed = true;
        console.warn(e);
        return [] as BskyPost[];
      }),
      readTrustedFeeds(sources),
    ]);
    const { verdicts, reposted, standalone, metaUris } = feeds;
    const byUri = new Map<string, BskyPost>();
    for (const p of tagged) {
      if (metaUris.has(p.uri) || optedOut(p.author)) continue;
      const q = quotedRecord(p.embed);
      if (q && hasTag(q)) continue; // commentary on another report
      byUri.set(p.uri, p);
    }
    reposted.forEach((p, uri) => byUri.set(uri, p));
    const missing = [...verdicts.keys()].filter((u) => !byUri.has(u));
    (await fetchPosts(missing)).forEach((p) => byUri.set(p.uri, p));

    const list = standalone.map((s) =>
      toItem(s.post, { verifiedBy: [s.by], evidence: s.evidence }),
    );
    const standaloneUris = new Set(standalone.map((s) => s.post.uri));
    const sourceDids = new Set(sources.map((m) => m.did).filter(Boolean));
    for (const [uri, p] of byUri) {
      if (standaloneUris.has(uri)) continue;
      if (sourceDids.has(p.author.did) && !verdicts.has(uri)) continue;
      const v = verdicts.get(uri);
      if (v?.rejected && !v.verifiedBy.size) continue;
      list.push(
        toItem(p, v ? { verifiedBy: [...v.verifiedBy], notes: v.notes, cleared: v.cleared } : {}),
      );
    }
    return { list, searchFailed };
  }

  return { resolveTrustedSources, loadItems };
}
