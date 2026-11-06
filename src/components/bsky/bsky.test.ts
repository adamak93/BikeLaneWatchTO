import { afterEach, describe, expect, it, vi } from 'vitest';
import { CONFIG, TAG } from '../../config.ts';
import { post, quoting, reportText } from '../../test/bluesky.ts';
import { createBlueskyReader } from './bsky.ts';
import type { BskyPost } from '../../shared/types.ts';

const SOURCE = { did: 'did:plc:source1', handle: 'source.bsky.social' };
const now = () => new Date().toISOString();

/** A fake Bluesky API: what the search finds, what the trusted source's feed holds. */
function fakeBluesky({
  search = [] as BskyPost[],
  feed = [] as { post: BskyPost; reason?: { $type: string } }[],
  posts = [] as BskyPost[],
  searchFails = false,
}) {
  const calls: string[] = [];
  vi.stubGlobal('fetch', async (url: string) => {
    const method = new URL(url).pathname.split('/').pop()!;
    calls.push(method);
    if (method === 'app.bsky.feed.searchPosts' && searchFails)
      return new Response('', { status: 500 });
    const body = {
      'app.bsky.actor.getProfiles': { profiles: [SOURCE] },
      'app.bsky.feed.searchPosts': { posts: search },
      'app.bsky.feed.getAuthorFeed': { feed },
      'app.bsky.feed.getPosts': { posts },
    }[method];
    return body ? Response.json(body) : new Response('', { status: 404 });
  });
  return calls;
}

async function load() {
  const B = createBlueskyReader({ ...CONFIG, TRUSTED_SOURCES: [SOURCE.handle] });
  const sources = await B.resolveTrustedSources();
  return B.loadItems(sources);
}

const repost = { $type: 'app.bsky.feed.defs#reasonRepost' };

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Bluesky reader', () => {
  it('a report reposted by a trusted source comes back verified', async () => {
    const report = post(reportText, { createdAt: now() });
    fakeBluesky({ search: [report], feed: [{ post: report, reason: repost }] });
    const { list, searchFailed } = await load();
    expect(searchFailed).toBe(false);
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ verified: true, verifiedBy: [SOURCE.handle] });
  });

  it('a report nobody verified comes back unverified', async () => {
    fakeBluesky({ search: [post(reportText, { createdAt: now() })] });
    const { list } = await load();
    expect(list).toHaveLength(1);
    expect(list[0]!.verified).toBe(false);
  });

  it('a quote-post with a note verifies it and shows the note', async () => {
    const report = post(reportText, { createdAt: now() });
    const quote = post(`Two trucks, confirmed #${TAG}`, {
      ...SOURCE,
      embed: quoting(report),
      createdAt: now(),
    });
    fakeBluesky({ search: [report, quote], feed: [{ post: quote }] });
    const { list } = await load();
    expect(list).toHaveLength(1);
    expect(list[0]!.notes).toEqual([{ by: SOURCE.handle, text: 'Two trucks, confirmed' }]);
  });

  it('#cleared marks the crew as gone', async () => {
    const report = post(reportText, { createdAt: now() });
    const quote = post(`Gone now #${TAG} #${CONFIG.CLEARED_TAG}`, {
      ...SOURCE,
      embed: quoting(report),
      createdAt: now(),
    });
    fakeBluesky({ search: [report], feed: [{ post: quote }] });
    const { list } = await load();
    expect(list[0]).toMatchObject({ cleared: true, verified: true });
  });

  it('#notverified hides the report', async () => {
    const report = post(reportText, { createdAt: now() });
    const quote = post(`#${TAG} #${CONFIG.REJECT_TAG}`, {
      ...SOURCE,
      embed: quoting(report),
      createdAt: now(),
    });
    fakeBluesky({ search: [report], feed: [{ post: quote }] });
    const { list } = await load();
    expect(list).toHaveLength(0);
  });

  it("a trusted source's own report is verified", async () => {
    const own = post(reportText, { ...SOURCE, createdAt: now() });
    fakeBluesky({ search: [own], feed: [{ post: own }] });
    const { list } = await load();
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ verified: true, verifiedBy: [SOURCE.handle] });
  });

  it('skips authors who opted out of logged-out viewing', async () => {
    const report = post(reportText, { createdAt: now() });
    report.author.labels = [{ val: '!no-unauthenticated' }];
    fakeBluesky({ search: [report] });
    expect((await load()).list).toHaveLength(0);
  });

  it('still returns verified reports when the search fails', async () => {
    const report = post(reportText, { createdAt: now() });
    fakeBluesky({ searchFails: true, feed: [{ post: report, reason: repost }] });
    const { list, searchFailed } = await load();
    expect(searchFailed).toBe(true);
    expect(list).toHaveLength(1);
  });

  it('falls back to bare handles when profiles fail to load', async () => {
    vi.stubGlobal('fetch', async () => new Response('', { status: 500 }));
    const B = createBlueskyReader({ ...CONFIG, TRUSTED_SOURCES: ['@someone.bsky.social'] });
    expect(await B.resolveTrustedSources()).toEqual([{ handle: 'someone.bsky.social' }]);
  });
});
