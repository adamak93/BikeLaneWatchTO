import { describe, expect, it, vi } from 'vitest';
import type { ManualWork } from '../config.ts';
import type { LatLng } from '../shared/types.ts';
import { demoPermits } from './demo.ts';
import {
  mergeWorks,
  permitLine,
  placeWorks,
  sameStretch,
  worksLinks,
  worksStatus,
} from './works.ts';

const NOW = Date.parse('2026-10-20T16:00:00Z');
const manual = (o: Partial<ManualWork> = {}): ManualWork => ({
  street: 'Bloor St W', from: 'Clissold Rd', to: 'Royal York Rd', start: '2026-10-13', end: '',
  details: 'MTO work.', source: 'https://news.example/story', ...o,
}); // prettier-ignore

describe('mergeWorks', () => {
  it('merges a hand-entered stretch into the City permit for the same stretch', () => {
    const permits = demoPermits(NOW); // permit-demo-1 is Bloor St W, Royal York Rd to Clissold Rd
    const merged = mergeWorks(permits, [manual({ title: 'Bloor West removal' })]);
    expect(merged).toHaveLength(3);
    expect(merged[0]).toMatchObject({
      id: 'permit-demo-1',
      title: 'Bloor West removal',
      details: 'MTO work.',
      newsUrl: 'https://news.example/story',
      permit: 'DEMO-1',
    });
  });

  it('keeps hand-entered work that matches no permit', () => {
    const merged = mergeWorks([], [manual()]);
    expect(merged).toEqual([
      expect.objectContaining({
        id: 'works-1',
        title: 'Bloor St W: Clissold Rd to Royal York Rd',
        permit: null,
      }),
    ]);
  });

  it('drops unsafe links', () => {
    expect(mergeWorks([], [manual({ source: 'javascript:alert(1)' })])[0]!.newsUrl).toBeNull();
  });
});

it('sameStretch ignores case, punctuation and direction', () => {
  expect(
    sameStretch(
      { street: 'Bloor St. W', from: 'Royal York Rd', to: 'Clissold Rd' },
      { street: 'bloor st w', from: 'Clissold Rd', to: 'Royal York Rd' },
    ),
  ).toBe(true);
});

describe('worksStatus', () => {
  const hand = mergeWorks([], [manual()])[0]!;
  it('uses whole Toronto days for hand-entered work', () => {
    expect(worksStatus({ ...hand, start: '2026-10-21' }, NOW)).toBe('planned');
    expect(worksStatus({ ...hand, start: '2026-10-20' }, NOW)).toBe('active');
    expect(worksStatus({ ...hand, end: '2026-10-19' }, NOW)).toBe('ended');
  });

  it('uses the times on City permits', () => {
    const [active, planned, ended] = mergeWorks(demoPermits(NOW), []);
    expect([active, planned, ended].map((w) => worksStatus(w!, NOW))).toEqual([
      'active',
      'planned',
      'ended',
    ]);
  });
});

describe('placeWorks', () => {
  const line: LatLng[] = [[43.64, -79.5], [43.65, -79.49]]; // prettier-ignore

  it('looks up stretches without a shape, and orders underway first', async () => {
    const locate = vi.fn(async () => line);
    const placed = await placeWorks(mergeWorks(demoPermits(NOW), []).reverse(), locate, NOW);
    expect(placed.map((w) => w.status)).toEqual(['active', 'planned', 'ended']);
    expect(locate).toHaveBeenCalledWith('Bloor St W', 'Royal York Rd', 'Clissold Rd');
  });

  it("leaves out work it can't place, and hand-entered work that has ended", async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const list = mergeWorks([], [manual(), manual({ from: 'A', to: 'B', end: '2026-10-01' })]);
    expect(await placeWorks(list, async () => null, NOW)).toEqual([]);
    expect(await placeWorks(list, async () => line, NOW)).toHaveLength(1);
  });
});

describe('labels', () => {
  const [permit] = mergeWorks(demoPermits(NOW), []);
  it('describes the permit', () => {
    expect(permitLine({ ...permit!, status: 'active', latlngs: [] })).toMatch(
      /^City permit: .+ – .+ · Demo Contracting Ltd\.$/,
    );
  });

  it('links to the source and the City permit', () => {
    const w = {
      ...permit!,
      newsUrl: 'https://news.example/story',
      status: 'active' as const,
      latlngs: [],
    };
    expect(worksLinks(w).map((l) => l.label)).toEqual(['Source', 'City permit']);
  });
});
