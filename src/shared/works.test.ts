import { describe, expect, it } from 'vitest';
import type { Work } from './types.ts';
import { mergeWorks, sameStretch } from './works.ts';

const work = (o: Partial<Work>): Work => ({
  id: 'w',
  street: 'Bloor St W',
  from: 'Royal York Rd',
  to: 'Clissold Rd',
  title: '',
  details: '',
  latlngs: [],
  sources: [],
  ...o,
});

describe('sameStretch', () => {
  it('matches cross streets in either order, ignoring case and punctuation', () => {
    expect(sameStretch(work({}), work({ from: 'clissold rd.', to: 'Royal York Rd' }))).toBe(true);
    expect(sameStretch(work({}), work({ to: 'Kipling Ave' }))).toBe(false);
  });
});

describe('mergeWorks', () => {
  const permit = work({
    id: 'permit-1',
    title: 'Bloor St W: Royal York Rd to Clissold Rd',
    details: 'Removal of asphalt and line marking.',
    latlngs: [
      [43.6475, -79.5108],
      [43.6471, -79.5125],
    ],
    sources: [{ kind: 'city-permit', label: 'City permit 1', url: null, asOf: '2026-10-13' }],
  });
  const mto = work({
    id: 'works-1',
    from: 'Clissold Rd',
    to: 'Royal York Rd',
    title: 'Bloor St W: Clissold Rd to Royal York Rd',
    details: 'MTO work to remove curbs.',
    sources: [{ kind: 'mto', label: 'MTO', url: 'https://example.com', asOf: '2026-10-13' }],
  });

  it('merges a hand-entered stretch into the matching permit, keeping both sources', () => {
    const [one, ...rest] = mergeWorks([permit], [mto]);
    expect(rest).toHaveLength(0);
    expect(one!.id).toBe('permit-1');
    expect(one!.latlngs).toHaveLength(2);
    expect(one!.details).toBe('MTO work to remove curbs.');
    expect(one!.sources.map((s) => s.kind)).toEqual(['mto', 'city-permit']);
  });

  it('keeps hand-entered stretches that match no permit', () => {
    expect(mergeWorks([], [mto])).toEqual([mto]);
  });
});
