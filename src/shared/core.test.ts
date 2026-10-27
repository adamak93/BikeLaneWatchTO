import { describe, expect, it } from 'vitest';
import {
  esc,
  hasTag,
  parseFields,
  safeUrl,
  streamInfo,
  toItem,
  todayToronto,
  torontoToDate,
} from './core.ts';
import { livePost, post, reportPost, TAG, twitchPost } from './testing/posts.ts';

describe('toItem', () => {
  it('turns a report post into a map item (where, heading, Toronto time, GPS)', () => {
    const it = toItem(reportPost);
    expect(it.kind).toBe('sighting');
    expect(it.where).toBe('Bloor St W & Islington Ave');
    expect(it.heading).toBe('East');
    expect(it.when).toBe('2026-10-14T11:30:00.000Z'); // 07:30 EDT
    expect(it.coords).toEqual([43.64468, -79.52345]);
    expect(it.media.images).toHaveLength(1);
  });

  it('uses the full link from the facet, not the shortened text', () => {
    const it = toItem(reportPost);
    expect(it.media.links.map((l) => l.uri)).toContain(
      'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    );
  });

  it('marks an unconfirmed post as a community source', () => {
    expect(toItem(reportPost).sources).toEqual([
      expect.objectContaining({ kind: 'community', label: '@reporter.bsky.social' }),
    ]);
  });

  it('lists each trusted source that confirmed it', () => {
    const it = toItem(reportPost, { verifiedBy: ['a.bsky.social', 'b.bsky.social'] });
    expect(it.sources.map((s) => [s.kind, s.label])).toEqual([
      ['trusted-bluesky', '@a.bsky.social'],
      ['trusted-bluesky', '@b.bsky.social'],
    ]);
  });

  it('survives a round trip through JSON (the Worker sends it as JSON)', () => {
    const it = toItem(reportPost);
    expect(JSON.parse(JSON.stringify(it))).toEqual(it);
  });
});

describe('livestreams (parsed, not shown)', () => {
  it('turns a YouTube live post into an embeddable stream', () => {
    const it = toItem(livePost);
    expect(it.kind).toBe('live');
    expect(it.stream).toMatchObject({ kind: 'embed', host: 'YouTube' });
    expect(it.stream?.embed).toMatch(/^https:\/\/www\.youtube-nocookie\.com\/embed\/dQw4w9WgXcQ/);
  });

  it('embeds Twitch with the given site as parent', () => {
    const link = toItem(twitchPost).media.links[0]!.uri;
    expect(streamInfo(link, 'bikelanewatch.example')?.embed).toContain(
      'parent=bikelanewatch.example',
    );
  });

  it('detects stream links across platforms', () => {
    const cases: Record<string, 'embed' | 'link'> = {
      'https://youtu.be/dQw4w9WgXcQ': 'embed',
      'https://m.youtube.com/watch?v=dQw4w9WgXcQ': 'embed',
      'https://kick.com/abc_def': 'embed',
      'https://www.instagram.com/someone/live/': 'link',
      'https://www.tiktok.com/@x/live': 'link',
      'https://www.youtube.com/@chan/live': 'link',
    };
    for (const [u, kind] of Object.entries(cases)) expect(streamInfo(u)?.kind, u).toBe(kind);
    expect(streamInfo('https://example.com/x')).toBeNull();
  });
});

describe('safety', () => {
  it('neutralises dangerous links and markup', () => {
    expect(safeUrl('javascript:alert(1)')).toBeNull();
    expect(safeUrl('data:text/html,hi')).toBeNull();
    expect(streamInfo('javascript:alert(1)')).toBeNull();
    expect(esc('<img src=x onerror="1">')).not.toMatch(/[<>"]/);
  });

  it('matches the hashtag exactly', () => {
    expect(hasTag(reportPost, TAG.toLowerCase())).toBe(true);
    expect(hasTag(post(`#${TAG}ers unrelated`), TAG.toLowerCase())).toBe(false);
  });
});

describe('Toronto time', () => {
  it('handles daylight saving', () => {
    expect(torontoToDate('2026-07-01', '12:00').toISOString()).toBe('2026-07-01T16:00:00.000Z');
    expect(torontoToDate('2026-12-01', '12:00').toISOString()).toBe('2026-12-01T17:00:00.000Z');
  });

  it("knows today's date in Toronto, not UTC", () => {
    expect(todayToronto(new Date('2026-10-28T02:00:00Z'))).toBe('2026-10-27'); // 10 pm EDT
  });
});

describe('parseFields', () => {
  it('ignores GPS outside Toronto', () => {
    expect(parseFields('Where: somewhere\nGPS: 45.50170,-73.56730').coords).toBeUndefined();
  });
});
