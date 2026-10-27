import { describe, expect, it } from 'vitest';
import type { StatusPayload } from '../../shared/types.ts';
import { pickStatus, workFromEntry } from './liveData.ts';

const NOW = Date.parse('2026-10-20T16:00:00Z');
const minsAgo = (m: number) => new Date(NOW - m * 60e3).toISOString();
const payload = (blueskyAge: number, permitsAge: number): StatusPayload => ({
  v: 2,
  generated: minsAgo(0),
  bluesky: {
    checked: minsAgo(blueskyAge),
    changed: minsAgo(blueskyAge),
    data: { items: [], trustedSources: [], searchFailed: false },
  },
  permits: {
    checked: minsAgo(permitsAge),
    changed: minsAgo(permitsAge),
    data: { works: [], review: [] },
  },
  errors: {},
});

describe('pickStatus', () => {
  it('uses fresh data from the Worker', () => {
    const r = pickStatus(payload(5, 30), NOW);
    expect(r.bluesky).not.toBeNull();
    expect(r.permits).not.toBeNull();
  });

  it('ignores reports older than 20 minutes (the browser reads Bluesky itself)', () => {
    expect(pickStatus(payload(21, 30), NOW).bluesky).toBeNull();
  });

  it('ignores permits older than 2 hours', () => {
    expect(pickStatus(payload(5, 121), NOW).permits).toBeNull();
  });

  it('copes with no Worker at all (local dev, static hosts)', () => {
    expect(pickStatus(null, NOW)).toEqual({ bluesky: null, permits: null });
  });
});

describe('workFromEntry', () => {
  it('keeps the entry as the source of the claim', () => {
    const w = workFromEntry({
      name: 'bloor',
      street: 'Bloor St W',
      from: 'Clissold Rd',
      to: 'Royal York Rd',
      title: 'Bloor St W: Clissold Rd to Royal York Rd',
      details: 'MTO work.',
      source: 'mto',
      link: 'https://example.com',
      start: '2026-10-13',
      end: null,
      confirmed: '2026-10-14',
    });
    expect(w.sources).toEqual([
      {
        kind: 'mto',
        label: 'Ministry of Transportation',
        url: 'https://example.com',
        asOf: '2026-10-14',
        start: '2026-10-13',
        end: null,
      },
    ]);
  });
});
