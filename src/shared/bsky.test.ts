import { describe, expect, it } from 'vitest';
import { createBluesky } from './bsky.ts';
import { config } from './config.ts';
import type { BskyPost } from './core.ts';
import { post, reportPost, TAG } from './testing/posts.ts';

const source = { did: 'did:plc:source1', handle: 'source.bsky.social' };
const C = { ...config, TRUSTED_SOURCES: [source.handle] };
const now = () => new Date().toISOString();

/** A fake Bluesky API: method name → response body. */
function fakeFetch(bodies: Record<string, unknown>): typeof fetch {
  return (async (url: string) => {
    const method = new URL(url).pathname.split('/').pop()!;
    const body = bodies[method];
    return { ok: !!body, status: body ? 200 : 404, json: async () => body } as Response;
  }) as typeof fetch;
}

const fresh = { ...reportPost, record: { ...reportPost.record, createdAt: now() } };

function load(feed: unknown[], search: BskyPost[] = [fresh]) {
  const B = createBluesky(
    C,
    fakeFetch({
      'app.bsky.actor.getProfiles': { profiles: [source] },
      'app.bsky.feed.searchPosts': { posts: search },
      'app.bsky.feed.getAuthorFeed': { feed },
      'app.bsky.feed.getPosts': { posts: [] },
    }),
  );
  return B.resolveTrustedSources().then((s) => B.loadItems(s));
}

const quote = (text: string) =>
  post(text, {
    uri: 'at://did:plc:source1/app.bsky.feed.post/q1',
    createdAt: now(),
    author: source,
    embed: {
      $type: 'app.bsky.embed.record#view',
      record: { ...fresh, $type: 'app.bsky.embed.record#viewRecord', value: fresh.record },
    },
  });

describe('Bluesky reader', () => {
  it('confirms a report reposted by a trusted source', async () => {
    const { list, searchFailed } = await load([
      { post: fresh, reason: { $type: 'app.bsky.feed.defs#reasonRepost' } },
    ]);
    expect(searchFailed).toBe(false);
    expect(list).toHaveLength(1);
    expect(list[0]!.verifiedBy).toEqual(['source.bsky.social']);
    expect(list[0]!.sources[0]).toMatchObject({ kind: 'trusted-bluesky' });
  });

  it('keeps a report nobody confirmed, as a community report', async () => {
    const { list } = await load([]);
    expect(list).toHaveLength(1);
    expect(list[0]!.verifiedBy).toEqual([]);
    expect(list[0]!.sources[0]).toMatchObject({ kind: 'community' });
  });

  it('marks a report cleared when a trusted source quote-posts it with #cleared', async () => {
    const { list } = await load([{ post: quote(`Gone now #${TAG} #cleared`) }]);
    expect(list).toHaveLength(1);
    expect(list[0]!.cleared).toBe(true);
    expect(list[0]!.notes).toEqual([{ by: source.handle, text: 'Gone now' }]);
  });

  it('hides a report a trusted source quote-posts with #notverified', async () => {
    const { list } = await load([{ post: quote(`#${TAG} #notverified`) }]);
    expect(list).toHaveLength(0);
  });

  it('reports a failed search without losing the trusted feeds', async () => {
    const B = createBluesky(
      C,
      fakeFetch({
        'app.bsky.actor.getProfiles': { profiles: [source] },
        'app.bsky.feed.getAuthorFeed': {
          feed: [{ post: fresh, reason: { $type: 'app.bsky.feed.defs#reasonRepost' } }],
        },
      }),
    );
    const { list, searchFailed } = await B.loadItems(await B.resolveTrustedSources());
    expect(searchFailed).toBe(true);
    expect(list).toHaveLength(1);
  });
});
