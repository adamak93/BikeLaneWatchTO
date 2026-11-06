import { describe, expect, it } from 'vitest';
import { TAG } from '../config.ts';
import { post, reportPost } from '../test/bluesky.ts';
import {
  esc,
  hasTag,
  parseFields,
  relTime,
  safeUrl,
  streamInfo,
  toItem,
  toLocalInput,
  torontoToDate,
} from './core.ts';

describe('toItem: a Bluesky post → a crew report', () => {
  it('reads where, heading, Toronto time and GPS from the post', () => {
    const it = toItem(reportPost());
    expect(it.kind).toBe('sighting');
    expect(it.where).toBe('Bloor St W & Islington Ave');
    expect(it.heading).toBe('East');
    expect(it.what).toBe('Crew removing lane');
    expect(it.when.toISOString()).toBe('2026-10-14T11:30:00.000Z'); // 07:30 EDT
    expect(it.coords).toEqual([43.64468, -79.52345]);
  });

  it('keeps photos, and takes the full link from the facet, not the shortened text', () => {
    const it = toItem(reportPost());
    expect(it.media.images).toHaveLength(1);
    expect(it.media.links.map((l) => l.uri)).toContain(
      'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    );
  });

  it('is unverified unless someone verified it', () => {
    expect(toItem(reportPost()).verified).toBe(false);
    expect(toItem(reportPost(), { verifiedBy: ['source.bsky.social'] }).verified).toBe(true);
  });

  it('survives a round trip through JSON (the Worker sends reports as JSON)', () => {
    const it = toItem(reportPost());
    expect(JSON.parse(JSON.stringify(it)).when).toBe(it.when.toISOString());
  });

  it('takes the fields from the quoted post when a trusted source posts evidence', () => {
    const original = reportPost();
    const own = post(`Confirmed #${TAG}`);
    const it = toItem(own, {
      verifiedBy: ['source'],
      evidence: { uri: original.uri, author: original.author, value: original.record },
    });
    expect(it.where).toBe('Bloor St W & Islington Ave');
    expect(it.media.links.some((l) => l.title?.startsWith('Evidence'))).toBe(true);
  });
});

describe('livestreams', () => {
  it('detects an embeddable YouTube stream', () => {
    const live = post(
      `🔴 LIVE at a bike lane removal #${TAG}\nLive: youtube.com/live/dQw4w9WgXcQ\nWhere: Bloor St W & Royal York Rd`,
      {
        links: [
          ['youtube.com/live/dQw4w9WgXcQ', 'https://www.youtube.com/live/dQw4w9WgXcQ?si=abc'],
        ],
      },
    );
    const it = toItem(live);
    expect(it.kind).toBe('live');
    expect(it.stream).toMatchObject({ kind: 'embed', host: 'YouTube' });
    expect(it.stream?.embed).toMatch(/^https:\/\/www\.youtube-nocookie\.com\/embed\/dQw4w9WgXcQ/);
  });

  it.each([
    ['https://youtu.be/dQw4w9WgXcQ', 'embed'],
    ['https://m.youtube.com/watch?v=dQw4w9WgXcQ', 'embed'],
    ['https://kick.com/abc_def', 'embed'],
    ['https://www.twitch.tv/somestreamer', 'embed'],
    ['https://www.instagram.com/someone/live/', 'link'],
    ['https://www.tiktok.com/@x/live', 'link'],
    ['https://www.youtube.com/@chan/live', 'link'],
  ])('%s → %s', (url, kind) => {
    expect(streamInfo(url)?.kind).toBe(kind);
  });

  it('ignores other sites', () => {
    expect(streamInfo('https://example.com/x')).toBeNull();
  });
});

describe('safety', () => {
  it('only lets http(s) links through', () => {
    expect(safeUrl('javascript:alert(1)')).toBeNull();
    expect(safeUrl('data:text/html,hi')).toBeNull();
    expect(safeUrl('https://bsky.app/x')).toBe('https://bsky.app/x');
    expect(streamInfo('javascript:alert(1)')).toBeNull();
  });

  it('escapes markup', () => {
    expect(esc('<img src=x onerror="1">')).not.toMatch(/[<>"]/);
    expect(esc(null)).toBe('');
  });
});

describe('hashtags', () => {
  it('matches the exact tag only', () => {
    expect(hasTag(reportPost(), TAG.toLowerCase())).toBe(true);
    expect(
      hasTag({ record: { text: `#${TAG}ers unrelated`, facets: [] } }, TAG.toLowerCase()),
    ).toBe(false);
  });

  it('finds a tag typed in the text without a facet', () => {
    expect(hasTag({ record: { text: `crew here #${TAG}` } }, TAG.toLowerCase())).toBe(true);
  });
});

describe('Toronto time', () => {
  it('handles daylight saving', () => {
    expect(torontoToDate('2026-07-01', '12:00').toISOString()).toBe('2026-07-01T16:00:00.000Z');
    expect(torontoToDate('2026-12-01', '12:00').toISOString()).toBe('2026-12-01T17:00:00.000Z');
  });

  it('formats for <input type="datetime-local"> in Toronto time', () => {
    expect(toLocalInput(new Date('2026-10-14T11:30:00Z'))).toBe('2026-10-14T07:30');
  });

  it('says how long ago', () => {
    const now = Date.parse('2026-10-14T12:00:00Z');
    expect(relTime(new Date(now - 20 * 1000), now)).toBe('just now');
    expect(relTime(new Date(now - 5 * 60e3), now)).toMatch(/5 min/);
    expect(relTime(new Date(now + 3 * 3600e3), now)).toMatch(/in 3 hr/);
  });
});

describe('parseFields', () => {
  it('ignores GPS outside Toronto', () => {
    expect(parseFields('Where: somewhere\nGPS: 45.50170,-73.56730').coords).toBeUndefined();
  });

  it('reads coordinates from map links', () => {
    expect(parseFields('https://www.openstreetmap.org/#map=17/43.66651/-79.40384').coords).toEqual([
      43.66651, -79.40384,
    ]);
  });

  it('accepts other ways people write the fields', () => {
    const f = parseFields('📍 Location - Yonge St & Bloor St\nDirection: north');
    expect(f.where).toBe('Yonge St & Bloor St');
    expect(f.heading).toBe('north');
  });
});
