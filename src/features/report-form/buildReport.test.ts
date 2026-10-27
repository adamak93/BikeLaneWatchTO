import { describe, expect, it } from 'vitest';
import { parseFields } from '../../shared/core.ts';
import { buildReport, graphemes, type ReportFields } from './buildReport.ts';

const fields: ReportFields = {
  what: 'Crew removing lane',
  where: 'Bloor St W & Islington Ave',
  heading: 'East',
  when: '2026-10-14T07:30',
  video: '',
  pin: [43.644681, -79.523449],
};

describe('buildReport', () => {
  it('writes the same post format as v1', () => {
    expect(buildReport(fields, 'TOBikeLaneWatch')).toBe(
      '🚧 Crew removing lane #TOBikeLaneWatch\nWhere: Bloor St W & Islington Ave\nHeading: East\nWhen: 2026-10-14 07:30\nGPS: 43.64468,-79.52345',
    );
  });

  it('round-trips through the parser the Worker uses', () => {
    const f = parseFields(buildReport(fields, 'TOBikeLaneWatch'));
    expect(f.where).toBe('Bloor St W & Islington Ave');
    expect(f.heading).toBe('East');
    expect(f.what).toBe('Crew removing lane');
    expect(f.when?.toISOString()).toBe('2026-10-14T11:30:00.000Z');
    expect(f.coords).toEqual([43.64468, -79.52345]);
  });

  it('leaves out optional lines and shows placeholders for missing required ones', () => {
    const text = buildReport({ ...fields, where: '', heading: '', when: '', pin: null }, 'X');
    expect(text).toBe('🚧 Crew removing lane #X\nWhere: …\nWhen: …');
  });
});

describe('graphemes', () => {
  it('counts what people see as characters', () => {
    expect(graphemes('🚧👍🏽')).toBe(2);
  });
});
