/* The basemap's data half, under Node: offline intersection lookup and placing stretches of road.
 * Uses the real public/basemap files, so a rebuilt basemap that breaks these lookups fails here.
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { CONFIG } from '../../config.ts';
import type { LatLng } from '../../shared/types.ts';
import { fetchPublic } from '../../test/fetchPublic.ts';
import { loadBasemap } from './basemap.ts';
import { findIntersection, streetBetween } from './intersections.ts';

const near = (a: LatLng, b: LatLng, metres: number) => {
  const dy = (a[0] - b[0]) * 110540;
  const dx = (a[1] - b[1]) * 111320 * Math.cos((a[0] * Math.PI) / 180);
  return Math.hypot(dx, dy) <= metres;
};
const lineKm = (pts: LatLng[]) =>
  pts.slice(1).reduce((sum, p, i) => {
    const q = pts[i]!;
    return (
      sum +
      Math.hypot((p[0] - q[0]) * 110.54, (p[1] - q[1]) * 111.32 * Math.cos((p[0] * Math.PI) / 180))
    );
  }, 0);

beforeAll(async () => {
  vi.stubGlobal('fetch', fetchPublic);
  await loadBasemap('/basemap/');
});

describe('offline intersections', () => {
  it.each([
    ['Bloor St W', 'Spadina Ave', [43.6667, -79.4038]],
    ['Yonge St', 'Davisville Ave', [43.6981, -79.3968]],
    ['University Ave', 'College St', [43.6598, -79.3904]],
    ['Bloor', 'Islington', [43.6449, -79.5236]],
    ['Queen St W', 'Spadina', [43.6487, -79.3963]],
    ["Queen's Park", 'Hoskin Ave', [43.665, -79.394]],
  ] as [string, string, LatLng][])('%s & %s is in the right place (±75 m)', async (a, b, want) => {
    const got = await findIntersection(a, b);
    expect(got).not.toBeNull();
    expect(near(got!, want, 75)).toBe(true);
  });

  it("doesn't invent places", async () => {
    expect(await findIntersection('Foo St', 'Bar Ave')).toBeNull();
  });
});

describe('ACTIVE_WORKS in src/config.ts', () => {
  it.each(CONFIG.ACTIVE_WORKS.map((w) => [`${w.street}: ${w.from} → ${w.to}`, w] as const))(
    '%s can be placed on the map',
    async (_, w) => {
      const pts = await streetBetween(w.street, w.from, w.to);
      expect(
        pts,
        `can't find ${w.street} between ${w.from} and ${w.to}: check the spelling against City street names`,
      ).not.toBeNull();
      const km = lineKm(pts!);
      expect(km, `${km.toFixed(2)} km: wrong cross street?`).toBeGreaterThan(0.05);
      expect(km).toBeLessThan(15);
      for (const d of [w.start, w.end].filter(Boolean)) expect(d).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    },
  );
});

it('basemap files stay within their size budget (gzipped)', () => {
  const gz = (f: string) =>
    zlib.gzipSync(
      fs.readFileSync(path.resolve(import.meta.dirname, '../../../public/basemap', f)),
      {
        level: 9,
      },
    ).length / 1024;
  expect(gz('core.json')).toBeLessThan(120);
  expect(gz('streets.json')).toBeLessThan(220);
});
