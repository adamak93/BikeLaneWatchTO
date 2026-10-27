// Reads crew reports from Bluesky's public, logged-out API. Shared by the app (when the Worker's
// data isn't available) and the Worker, which runs the same code on a timer. Port of v1's site/bsky.js.
import { hasTag, optedOut, quotedRecord, recOf, tagsOf, toItem, type BskyPost } from './core.ts';
import type { SiteConfig } from './config.ts';
import type { Note, Report, TrustedSource } from './types.ts';

const BSKY = ['https://api.bsky.app/xrpc', 'https://public.api.bsky.app/xrpc'];

type Config = Pick<
  SiteConfig,
  'HASHTAG' | 'TRUSTED_SOURCES' | 'CLEARED_TAG' | 'REJECT_TAG' | 'LOOKBACK_HOURS'
>;

interface Verdict {
  verifiedBy: Set<string>;
  notes: Note[];
  cleared: boolean;
  rejected: boolean;
}

export function createBluesky(C: Config, fetchFn: typeof fetch = (...a) => fetch(...a)) {
  const TAG = C.HASHTAG.replace(/^#/, '');
  const TAG_LC = TAG.toLowerCase();
  const tagged = (p: BskyPost) => hasTag(p, TAG_LC);

  async function xrpc<T>(method: string, params: Record<string, string> | string[][]): Promise<T> {
    const qs = new URLSearchParams(params).toString();
    let err: unknown;
    for (const base of BSKY) {
      try {
        const r = await fetchFn(`${base}/${method}?${qs}`);
        if (r.ok) return (await r.json()) as T;
        err = new Error(`${method}: HTTP ${r.status}`);
      } catch (e) {
        err = e;
      }
    }
    throw err;
  }

  async function resolveTrustedSources(): Promise<TrustedSource[]> {
    const handles = C.TRUSTED_SOURCES.map((h) => h.replace(/^@/, ''));
    if (!handles.length) return [];
    try {
      const { profiles } = await xrpc<{ profiles: TrustedSource[] }>(
        'app.bsky.actor.getProfiles',
        handles.map((h) => ['actors', h]),
      );
      return profiles.map(({ handle, did, avatar }) => ({ handle, did, avatar }));
    } catch {
      return handles.map((handle) => ({ handle }));
    }
  }

  // The logged-out API rejects `since`, so page by latest and stop at the cutoff.
  const newerThan = (p: BskyPost, cutoff: number) =>
    new Date(recOf(p).createdAt ?? p.indexedAt ?? 0).getTime() >= cutoff;

  async function searchTagged(): Promise<BskyPost[]> {
    const cutoff = Date.now() - C.LOOKBACK_HOURS * 3600e3;
    const out: BskyPost[] = [];
    let cursor: string | undefined;
    for (let page = 0; page < 3; page++) {
      const params: Record<string, string> = { q: `#${TAG}`, sort: 'latest', limit: '100' };
      if (cursor) params.cursor = cursor;
      const d = await xrpc<{ posts?: BskyPost[]; cursor?: string }>(
        'app.bsky.feed.searchPosts',
        params,
      );
      const posts = d.posts ?? [];
      out.push(...posts.filter((x) => newerThan(x, cutoff)));
      cursor = d.cursor;
      if (!cursor || posts.length < 100 || !posts.every((x) => newerThan(x, cutoff))) break;
    }
    return out;
  }

  /** Reposts, quote-posts (#cleared / #notverified) and own reports by the trusted sources. */
  async function readTrustedFeeds(sources: TrustedSource[]) {
    const verdicts = new Map<string, Verdict>();
    const posts = new Map<string, BskyPost>();
    const standalone: { post: BskyPost; by: string; evidence: BskyPost | null }[] = [];
    const metaUris = new Set<string>();
    const verdict = (uri: string) => {
      let v = verdicts.get(uri);
      if (!v)
        verdicts.set(
          uri,
          (v = { verifiedBy: new Set(), notes: [], cleared: false, rejected: false }),
        );
      return v;
    };
    const strip = new RegExp(`#(${TAG}|${C.CLEARED_TAG}|${C.REJECT_TAG})\\b`, 'gi');
    await Promise.all(
      sources.map(async (m) => {
        type Feed = { feed: { post: BskyPost; reason?: { $type?: string } }[] };
        let feed: Feed['feed'];
        try {
          ({ feed } = await xrpc<Feed>('app.bsky.feed.getAuthorFeed', {
            actor: m.did ?? m.handle,
            limit: '100',
            filter: 'posts_no_replies',
          }));
        } catch (e) {
          console.warn('Trusted-source feed failed', m.handle, e);
          return;
        }
        for (const item of feed) {
          const p = item.post;
          if (item.reason?.$type === 'app.bsky.feed.defs#reasonRepost') {
            if (tagged(p)) {
              verdict(p.uri).verifiedBy.add(m.handle);
              posts.set(p.uri, p);
            }
            continue;
          }
          if (!tagged(p)) continue;
          const q = quotedRecord(p.embed);
          if (q && tagged(q)) {
            metaUris.add(p.uri);
            const v = verdict(q.uri);
            const tags = tagsOf(p);
            const note = (recOf(p).text ?? '').replace(strip, '').trim();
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
    return { verdicts, posts, standalone, metaUris };
  }

  async function fetchPosts(uris: string[]): Promise<BskyPost[]> {
    const out: BskyPost[] = [];
    for (let i = 0; i < uris.length; i += 25) {
      try {
        const { posts } = await xrpc<{ posts: BskyPost[] }>(
          'app.bsky.feed.getPosts',
          uris.slice(i, i + 25).map((u) => ['uris', u]),
        );
        out.push(...posts);
      } catch (e) {
        console.warn('getPosts failed', e);
      }
    }
    return out;
  }

  async function loadItems(
    sources: TrustedSource[],
  ): Promise<{ list: Report[]; searchFailed: boolean }> {
    let searchFailed = false;
    const [found, feeds] = await Promise.all([
      searchTagged().catch((e) => {
        searchFailed = true;
        console.warn(e);
        return [] as BskyPost[];
      }),
      readTrustedFeeds(sources),
    ]);
    const { verdicts, posts, standalone, metaUris } = feeds;
    const byUri = new Map<string, BskyPost>();
    for (const p of found) {
      if (metaUris.has(p.uri) || optedOut(p.author)) continue;
      const q = quotedRecord(p.embed);
      if (q && tagged(q)) continue; // commentary on another report
      byUri.set(p.uri, p);
    }
    posts.forEach((p, uri) => byUri.set(uri, p));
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
