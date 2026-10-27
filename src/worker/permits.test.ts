import { describe, expect, it } from 'vitest';
import { sourceStatus } from '../shared/sources.ts';
import realRecords from './fixtures/permits-2026-10-27.json' with { type: 'json' };
import { classify, update, type PermitRecord } from './permits.ts';

const real = realRecords as PermitRecord[];
const byId = (id: string) => real.find((r) => r.id === id)!;

const rec = (o: Partial<PermitRecord>): PermitRecord => ({
  id: 'Tor-X',
  road: 'Bloor St W',
  name: '',
  latitude: '43.6470',
  longitude: '-79.5120',
  startTime: String(Date.parse('2026-10-13T04:01:00Z')),
  endTime: String(Date.parse('2026-11-18T04:59:00Z')),
  contractor: 'Verdi Alliance Civil',
  description: '',
  specialEvent: 'No',
  fromRoad: 'Royal York Rd',
  toRoad: 'Clissold Rd',
  maxImpact: 'High',
  geoPolyline:
    '[-79.510820,43.647480],[-79.511360,43.647360],[-79.511360,43.647360],[-79.512480,43.647120]',
  ...o,
});

// Same layout as the live feed, including the invalid "\ " escape it has carried.
const feed = (records: PermitRecord[]) =>
  `{"Closure": [${records.map((r) => JSON.stringify(r)).join(',\n')}                ]}`.replace(
    'Water - Sewer',
    'Water \\ Sewer',
  );

describe('classify: real records from the City feed (Oct 27, 2026)', () => {
  const cases: [id: string, expected: ReturnType<typeof classify>, why: string][] = [
    ['Tor-RD032026-228', 'removal', 'the Bloor removal permit: "line configuration works"'],
    ['Tor-RD012026-1940', 'review', 'Yonge: "no impact to … bicycles" is not removal'],
    ['Tor-RD52026-4238-5', 'review', 'University Ave watermain: high impact, not removal'],
    ['Tor-RD52026-6471-1', 'review', "Queen's Park Cres E road construction (v1 never saw this street)"],
    ['Tor-RD52026-6962-6', null, 'Bloor sidewalk repairs, medium impact'],
    ['Tor-RD1H2026-2311-1', null, 'Bloor at Laurel Ave: west of the bike lanes'],
    ['Tor-RD042026-1429-1', null, 'Yonge in North York: no bike lanes there'],
    ['8920632', null, 'Avenue Rd north of Davenport: no bike lanes there'],
    ['Tor-RD042026-1366-1', null, 'Bloor St E survey work, medium impact'],
  ];
  for (const [id, expected, why] of cases) {
    it(`${id}: ${why}`, () => expect(classify(byId(id))).toBe(expected));
  }
});

describe('classify: wording', () => {
  const kind = (description: string) => classify(rec({ description }));
  it('treats layout changes as removal', () => {
    expect(kind('Removal of bike lane bollards')).toBe('removal');
    expect(kind('Cycle track removal and lane conversion')).toBe('removal');
    expect(kind('Lane reconfiguration works')).toBe('removal');
  });
  it('sends repainting-type wording to review, not the map', () => {
    expect(kind('Line marking refresh')).toBe('review');
    expect(kind('Pavement markings')).toBe('review');
  });
  it('ignores events', () => {
    expect(kind('Road closed for the Toronto Waterfront Marathon')).toBeNull();
    expect(classify(rec({ description: 'Bike lane closed', specialEvent: 'Yes' }))).toBeNull();
  });
});

describe('update', () => {
  const records = [
    rec({
      id: 'Tor-RD032026-228',
      description:
        'Toronto-TMC: Removal of asphalt and line marking. New asphalt and line configuration works.',
    }),
    rec({ id: 'Tor-WATER', road: 'Queen St W', description: 'Toronto-TMC: Water - Sewer' }),
    rec({
      id: 'Tor-UNIV',
      road: 'University Ave',
      latitude: '43.6530',
      longitude: '-79.3880',
      fromRoad: 'Armoury St',
      toRoad: 'Dundas St W',
      description: 'Installation of watermain',
    }),
    rec({ id: 'Tor-SMALL', description: 'Sidewalk repair', maxImpact: 'Low' }),
  ];

  it('finds the removal permit and sends other high-impact work to review', () => {
    const r = update(feed(records), {}, Date.parse('2026-10-15T12:00:00Z'));
    expect(r.works.map((w) => w.permit?.id)).toEqual(['Tor-RD032026-228']);
    const w = r.works[0]!;
    expect(w.title).toBe('Bloor St W: Royal York Rd to Clissold Rd');
    expect(w.details).toMatch(/^Removal of asphalt/); // "Toronto-TMC:" prefix removed
    expect(w.latlngs).toEqual([
      [43.64748, -79.51082],
      [43.64736, -79.51136],
      [43.64712, -79.51248],
    ]);
    expect(w.sources[0]).toMatchObject({ kind: 'city-permit', label: 'City permit Tor-RD032026-228' });
    expect(r.review.map((x) => x.permit?.id)).toEqual(['Tor-UNIV']);
  });

  it('goes scheduled → permit active → ended after the City drops it → forgotten 60 days later', () => {
    const day = 864e5;
    const start = Date.parse('2026-10-13T04:01:00Z');
    const statusAt = (r: ReturnType<typeof update>, now: number) => sourceStatus(r.works[0]!.sources[0]!, now);

    const before = update(feed(records), {}, start - 2 * day);
    expect(statusAt(before, start - 2 * day)).toBe('scheduled');
    const during = update(feed(records), before.seen, start + day);
    expect(statusAt(during, start + day)).toBe('permit');

    const gone = update(feed(records.slice(1)), during.seen, start + 10 * day);
    expect(gone.works[0]!.sources[0]!.dropped).toBe(true);
    expect(statusAt(gone, start + 10 * day)).toBe('ended');

    const later = update(feed(records.slice(1)), gone.seen, Date.parse('2026-11-18T05:00:00Z') + 61 * day);
    expect(later.works).toHaveLength(0);
  });

  it('forgets a dropped permit with no end date 60 days after the City dropped it', () => {
    const noEnd = [rec({ ...records[0], endTime: undefined })];
    const day = 864e5;
    const t0 = Date.parse('2026-10-15T12:00:00Z');
    const listed = update(feed(noEnd), {}, t0);
    const dropped = update(feed([]), listed.seen, t0 + day);
    const still = update(feed([]), dropped.seen, t0 + 59 * day);
    expect(still.works).toHaveLength(1);
    expect(update(feed([]), still.seen, t0 + 62 * day).works).toHaveLength(0);
  });

  it('gives the same output on a rerun with no changes (so the Worker skips the KV writes)', () => {
    const t0 = Date.parse('2026-10-15T12:00:00Z');
    const a = update(feed(records), {}, t0);
    const b = update(feed(records), a.seen, t0 + 15 * 60e3);
    expect(JSON.stringify(b.works)).toBe(JSON.stringify(a.works));
    expect(JSON.stringify(b.seen)).toBe(JSON.stringify(a.seen));
  });

  it('stays cheap on a feed the size of the real one (~4 MB)', () => {
    const filler = Array.from({ length: 3000 }, (_, i) =>
      rec({ id: `Tor-F${i}`, road: 'Queen St E', description: 'x'.repeat(900) }),
    );
    const big = feed([...filler.slice(0, 1500), records[0]!, ...filler.slice(1500)]);
    expect(big.length).toBeGreaterThan(3e6);
    const t = performance.now();
    const r = update(big, {});
    const ms = performance.now() - t;
    expect(r.works).toHaveLength(1);
    // The Workers Free plan allows 10 ms of CPU per timer run; leave room for slow CI machines.
    expect(ms).toBeLessThan(40);
  });
});
