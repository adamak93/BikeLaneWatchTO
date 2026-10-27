// Offline geocoding against the real basemap in public/map (ported from v1's check.mjs).
import fs from 'node:fs';
import path from 'node:path';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { LatLng } from '../../shared/types.ts';
import { VectorMap } from './vector-map.js';

const PUBLIC = path.join(import.meta.dirname, '..', '..', '..', 'public');

beforeAll(() => {
  vi.stubGlobal('fetch', async (url: string) => {
    const file = path.join(PUBLIC, url.split('?')[0]!);
    return {
      ok: fs.existsSync(file),
      status: 404,
      json: async () => JSON.parse(fs.readFileSync(file, 'utf8')),
    };
  });
  void VectorMap.load('map/');
});

/** Distance in metres, good enough at Toronto's latitude. */
const metres = (a: LatLng, b: LatLng) => {
  const dy = (a[0] - b[0]) * 110540;
  const dx = (a[1] - b[1]) * 111320 * Math.cos((a[0] * Math.PI) / 180);
  return Math.hypot(dx, dy);
};
const km = (pts: LatLng[]) =>
  pts.slice(1).reduce((sum, p, i) => sum + metres(pts[i]!, p) / 1000, 0);

describe('findIntersection', () => {
  const KNOWN: [string, string, LatLng][] = [
    ['Bloor St W', 'Spadina Ave', [43.6667, -79.4038]],
    ['Yonge St', 'Davisville Ave', [43.6981, -79.3968]],
    ['University Ave', 'College St', [43.6598, -79.3904]],
    ['Bloor', 'Islington', [43.6449, -79.5236]],
    ['Queen St W', 'Spadina', [43.6487, -79.3963]],
    ["Queen's Park", 'Hoskin Ave', [43.665, -79.394]],
    ['Avenue Rd', 'Davenport Rd', [43.6747, -79.3966]],
  ];

  for (const [a, b, want] of KNOWN) {
    it(`finds ${a} & ${b} within 75 m`, async () => {
      const got = await VectorMap.findIntersection(a, b);
      expect(got).not.toBeNull();
      expect(metres(got!, want)).toBeLessThan(75);
    });
  }

  it('returns null for streets that do not exist', async () => {
    expect(await VectorMap.findIntersection('Foo St', 'Bar Ave')).toBeNull();
  });
});

describe('streetBetween', () => {
  it('traces Bloor St W between Royal York Rd and Clissold Rd', async () => {
    const pts = await VectorMap.streetBetween('Bloor St W', 'Royal York Rd', 'Clissold Rd');
    expect(pts!.length).toBeGreaterThanOrEqual(2);
    expect(km(pts!)).toBeGreaterThan(0.5);
    expect(km(pts!)).toBeLessThan(2);
  });
});
