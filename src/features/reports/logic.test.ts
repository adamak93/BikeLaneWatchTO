import { describe, expect, it } from 'vitest';
import type { ReportItem, WorkItem } from '../../app/appContext.ts';
import { demoPermits, demoReports } from '../../app/data/demo.ts';
import { titleOf } from '../../shared/titles.ts';
import { orderReports, splitWorks, summary } from './logic.ts';

const [r1, r2, r3, r4] = demoReports(Date.parse('2026-10-20T16:00:00Z'));
const rep = (report: typeof r1, status: ReportItem['status']): ReportItem => ({
  report: report!,
  status,
});
const work = (status: WorkItem['status'], i = 0): WorkItem => ({ work: demoPermits()[i]!, status });

describe('titleOf', () => {
  it('uses the "Where:" line, else the first line of the post', () => {
    expect(titleOf({ where: 'Bloor & Spadina', text: '' })).toBe('Bloor & Spadina');
    expect(titleOf({ where: null, text: '🚧 Trucks near the park #TOBikeLaneWatch\nmore' })).toBe(
      'Trucks near the park',
    );
    expect(titleOf({ where: null, text: '' })).toBe('Location not given');
  });
});

describe('orderReports', () => {
  it('puts confirmed first, then upcoming, unverified and cleared', () => {
    const order = orderReports([
      rep(r4, 'cleared'),
      rep(r3, 'unverified'),
      rep(r2, 'upcoming'),
      rep(r1, 'confirmed'),
    ]);
    expect(order.map((x) => x.status)).toEqual(['confirmed', 'upcoming', 'unverified', 'cleared']);
  });
});

describe('splitWorks', () => {
  it('lists current works by strength and keeps ended ones apart', () => {
    const { current, ended } = splitWorks([
      work('ended', 2),
      work('scheduled', 1),
      work('permit', 0),
    ]);
    expect(current.map((w) => w.status)).toEqual(['permit', 'scheduled']);
    expect(ended.map((w) => w.status)).toEqual(['ended']);
  });
});

describe('summary', () => {
  it('never calls a permit alone "underway"', () => {
    expect(summary([], [work('permit')])).toBe('1 active permit');
  });

  it('counts removals stated by the MTO or organizers as underway', () => {
    expect(summary([rep(r1, 'confirmed'), rep(r3, 'unverified')], [work('notice')])).toBe(
      '🚧 1 removal underway · 1 confirmed · 1 unverified',
    );
  });

  it('counts confirmed crew reports and unverified ones separately', () => {
    expect(summary([rep(r1, 'confirmed'), rep(r2, 'upcoming')], [])).toBe(
      '2 confirmed crew reports',
    );
    expect(summary([rep(r3, 'unverified')], [])).toBe('1 unverified');
  });

  it('says so when there is nothing', () => {
    expect(summary([rep(r4, 'cleared')], [work('scheduled'), work('ended')])).toBe(
      'No crews reported right now',
    );
  });
});
