// The content check: the real files in content/ follow the rules in CONTENT.md, and every
// hand-entered stretch of work can be found on the map. Runs in CI with the other tests.
import fs from 'node:fs';
import path from 'node:path';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { VectorMap } from '../../src/features/map/vector-map.js';
import type { LatLng } from '../../src/shared/types.ts';
import { loadContent } from './load.ts';

const content = loadContent(); // throws, listing every problem, if any file breaks a rule
const PUBLIC = path.join(import.meta.dirname, '..', '..', 'public');

beforeAll(() => {
  vi.stubGlobal('fetch', async (url: string) => {
    const file = path.join(PUBLIC, url.split('?')[0]!);
    return { ok: true, json: async () => JSON.parse(fs.readFileSync(file, 'utf8')) };
  });
  void VectorMap.load('map/');
});

const km = (pts: LatLng[]) =>
  pts.slice(1).reduce((sum, p, i) => {
    const q = pts[i]!;
    const dy = (p[0] - q[0]) * 110.54;
    const dx = (p[1] - q[1]) * 111.32 * Math.cos((p[0] * Math.PI) / 180);
    return sum + Math.hypot(dx, dy);
  }, 0);

describe('content/', () => {
  it('has the info sections the page lays out', () => {
    for (const name of [
      'disclaimer',
      'emergency',
      'legal-help',
      'get-involved',
      'rights',
      'removals',
      'verification',
      'privacy',
      'footer',
    ]) {
      expect(content.info[name], `content/info/${name}.md`).toBeDefined();
    }
  });

  it('gives the emergency section its number and phone link', () => {
    expect(content.info.emergency?.meta).toMatchObject({
      number: expect.any(String),
      phone: expect.stringMatching(/^tel:/),
    });
  });

  for (const w of content.works) {
    it(`content/works/${w.name}.md: ${w.street} between ${w.from} and ${w.to} is on the map`, async () => {
      const pts = await VectorMap.streetBetween(w.street, w.from, w.to);
      expect(
        pts,
        "can't find it: check the street names against the City's (e.g. Rd, Ave, St W)",
      ).not.toBeNull();
      const length = km(pts!);
      expect(length, `${length.toFixed(2)} km: wrong cross street?`).toBeGreaterThan(0.05);
      expect(length, `${length.toFixed(2)} km: wrong cross street?`).toBeLessThan(15);
    });
  }
});
