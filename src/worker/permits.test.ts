import { describe, expect, it } from 'vitest';
import { classify, polyline, update, type CityRecord } from './permits.ts';

/** A record shaped like the City's feed. */
const rec = (o: Partial<CityRecord>): CityRecord => ({
  id: 'Tor-X', road: 'Bloor St W', name: '', latitude: '43.6470', longitude: '-79.5120',
  startTime: String(Date.parse('2026-10-13T04:01:00Z')), endTime: String(Date.parse('2026-11-18T04:59:00Z')),
  contractor: 'Verdi Alliance Civil', description: '', specialEvent: 'No', fromRoad: 'Royal York Rd', toRoad: 'Clissold Rd',
  maxImpact: 'High', geoPolyline: '[-79.510820,43.647480],[-79.511360,43.647360],[-79.511360,43.647360],[-79.512480,43.647120]',
  ...o,
}); // prettier-ignore

/** Same layout as the live feed, including the invalid "\ " escape it has carried. */
const feed = (records: CityRecord[]) =>
  `{"Closure": [${records.map((r) => JSON.stringify(r)).join(',\n')}                ]}`.replace('Water - Sewer', 'Water \\ Sewer');

const records = [
  rec({ id: 'Tor-RD032026-228', description: 'Toronto-TMC: Removal of asphalt and line marking. New asphalt and line configuration works.' }),
  rec({ id: 'Tor-WATER', road: 'Queen St W', description: 'Toronto-TMC: Water - Sewer' }),
  rec({ id: 'Tor-RUN', description: 'Road is temporarily closed due to the Toronto Waterfront Marathon', specialEvent: 'Yes' }),
  rec({ id: 'Tor-UNIV', road: 'University Ave', fromRoad: 'Armoury St', toRoad: 'Dundas St W', description: 'Installation of watermain' }),
  rec({ id: 'Tor-YONGE-N', road: 'Yonge St', latitude: '43.7600', description: 'Bike lane removal' }),
  rec({ id: 'Tor-SMALL', description: 'Sidewalk repair', maxImpact: 'Low' }),
];

const DAY = 864e5;
const start = Date.parse('2026-10-13T04:01:00Z');

describe('City permits → removal work', () => {
  const now = Date.parse('2026-10-15T12:00:00Z');
  const r = update(feed(records), {}, now);

  it('finds the bike lane removal and nothing else', () => {
    expect(r.works.map((w) => w.permit)).toEqual(['Tor-RD032026-228']);
    const w = r.works[0]!;
    expect(w.status).toBe('active');
    expect(w.title).toBe('Bloor St W: Royal York Rd to Clissold Rd');
    expect(w.details).toMatch(/^Removal of asphalt/); // "Toronto-TMC:" prefix removed
    expect(w.latlngs).toEqual([[43.64748, -79.51082], [43.64736, -79.51136], [43.64712, -79.51248]]); // repeated point dropped
  });

  it('sends other high-impact work on the corridors to review', () => {
    expect(r.review.map((x) => x.permit)).toEqual(['Tor-UNIV']);
  });

  it('lists other work on the at-risk streets as City work (not the removal, the marathon, or other streets)', () => {
    expect(r.cityWork.map((x) => x.permit)).toEqual(['Tor-SMALL', 'Tor-UNIV']);
  });

  it('drops City work after its end date', () => {
    expect(update(feed(records), {}, Date.parse('2026-11-19T00:00:00Z')).cityWork).toHaveLength(0);
  });

  it("gives the same output whatever the feed's order (or the Worker rewrites KV every run)", () => {
    expect(JSON.stringify(update(feed([...records].reverse()), {}, now).cityWork)).toBe(JSON.stringify(r.cityWork));
  });
});

describe('removal permit lifecycle', () => {
  it('is scheduled, then "permit ended" after the City drops it, then forgotten after 60 days', () => {
    const first = update(feed(records), {}, start - 2 * DAY);
    expect(first.works[0]!.status).toBe('planned');
    const gone = update(feed(records.slice(1)), first.seen, start + 10 * DAY);
    expect(gone.works.map((w) => w.status)).toEqual(['ended']);
    const later = update(feed(records.slice(1)), gone.seen, Date.parse('2026-11-18T05:00:00Z') + 61 * DAY);
    expect(later.works).toHaveLength(0);
  });

  it('remembers when it first saw a permit', () => {
    const first = update(feed(records), {}, start);
    const again = update(feed(records), first.seen, start + DAY);
    expect(again.works[0]!.firstSeen).toBe(new Date(start).toISOString());
  });
});

describe('classify', () => {
  it('only counts the at-risk stretch of a street', () => {
    expect(classify(rec({ road: 'Yonge St', latitude: '43.68', description: 'line marking' }))).toBe('removal');
    expect(classify(rec({ road: 'Yonge St', latitude: '43.76', description: 'line marking' }))).toBeNull();
    expect(classify(rec({ road: 'Queen St W', description: 'line marking' }))).toBeNull();
  });

  it('ignores events', () => {
    expect(classify(rec({ description: 'Pride parade' }))).toBeNull();
  });
});

describe('polyline', () => {
  it('survives bad input', () => {
    expect(polyline('not json')).toEqual([]);
    expect(polyline(undefined)).toEqual([]);
  });
});

it('stays cheap on a feed the size of the real one (~4 MB)', () => {
  const filler = Array.from({ length: 3000 }, (_, i) => rec({ id: `Tor-F${i}`, road: 'Queen St E', description: 'x'.repeat(900) }));
  const big = feed([...filler.slice(0, 1500), records[0]!, ...filler.slice(1500)]);
  expect(big.length).toBeGreaterThan(3e6);
  const t = performance.now();
  const r = update(big, {});
  const ms = performance.now() - t;
  expect(r.works).toHaveLength(1);
  // The Workers Free plan allows 10 ms of CPU per timer run; leave room for slower test machines.
  expect(ms).toBeLessThan(25);
});
