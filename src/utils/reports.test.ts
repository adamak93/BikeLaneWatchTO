import { describe, expect, it } from 'vitest';
import { CONFIG } from '../config.ts';
import type { Report } from '../shared/types.ts';
import { demoReports } from './demo.ts';
import { isVisible, sortReports, statusOf, summary, titleOf } from './reports.ts';

const NOW = Date.parse('2026-10-14T12:00:00Z');
const H = 3600e3;
const report = (o: Partial<Report>): Report => ({
  ...demoReports(NOW)[0]!,
  notes: [],
  verified: true,
  cleared: false,
  when: new Date(NOW),
  ...o,
});

describe('statusOf', () => {
  it.each([
    [{ when: new Date(NOW - H) }, 'active'],
    [{ when: new Date(NOW + 2 * H) }, 'upcoming'],
    [{ when: new Date(NOW + 10 * 60e3) }, 'active'], // within 30 minutes counts as now
    [{ verified: false }, 'pending'],
    [{ cleared: true }, 'cleared'],
    [{ cleared: true, verified: false }, 'cleared'],
    [{ when: new Date(NOW - (CONFIG.EXPIRE_HOURS + 1) * H) }, 'expired'],
  ] as [Partial<Report>, string][])('%o → %s', (o, want) => {
    expect(statusOf(report(o), NOW)).toBe(want);
  });
});

describe('isVisible', () => {
  it('hides unverified reports unless the visitor asked for them', () => {
    const r = report({ verified: false });
    expect(isVisible(r, false, NOW)).toBe(false);
    expect(isVisible(r, true, NOW)).toBe(true);
  });

  it('never shows expired reports', () => {
    expect(isVisible(report({ when: new Date(NOW - 100 * H) }), true, NOW)).toBe(false);
  });
});

it('sorts: now (newest first), upcoming (soonest first), unverified, cleared', () => {
  const list = [
    report({ id: 'cleared', cleared: true }),
    report({ id: 'pending', verified: false }),
    report({ id: 'later', when: new Date(NOW + 5 * H) }),
    report({ id: 'soon', when: new Date(NOW + 2 * H) }),
    report({ id: 'old', when: new Date(NOW - 3 * H) }),
    report({ id: 'new', when: new Date(NOW - H) }),
  ];
  expect(sortReports(list, NOW).map((r) => r.id)).toEqual([
    'new',
    'old',
    'soon',
    'later',
    'pending',
    'cleared',
  ]);
});

describe('summary', () => {
  it('counts verified and unverified reports', () => {
    expect(summary([report({}), report({ verified: false })], 0, NOW)).toBe(
      '1 verified crew location · 1 unverified',
    );
    expect(summary([], 0, NOW)).toBe('No crews reported right now');
    expect(summary([report({ verified: false })], 0, NOW)).toBe('No verified crews · 1 unverified');
  });

  it('leads with removals underway', () => {
    expect(summary([], 2, NOW)).toBe('🚧 2 removals underway · no crew reports');
  });
});

describe('titleOf', () => {
  it('uses Where, or the first line of the text without tags and links', () => {
    expect(titleOf({ where: 'Bloor & Spadina', text: '' })).toBe('Bloor & Spadina');
    expect(
      titleOf({ where: null, text: '🚧 #TOBikeLaneWatch\nTrucks at Bloor https://x.example' }),
    ).toBe('Trucks at Bloor');
    expect(titleOf({ where: null, text: '' })).toBe('Location not given');
  });
});
