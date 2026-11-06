import { describe, expect, it } from 'vitest';
import { TAG } from '../../config.ts';
import { hasTag, parseFields } from '../../shared/core.ts';
import { buildReport, composeUrl, graphemes, type ReportForm } from './buildReport.ts';

const form = (o: Partial<ReportForm> = {}): ReportForm => ({
  what: 'Crew removing lane', where: 'Bloor St W & Islington Ave', heading: '', when: '2026-10-14T07:30', video: '', pin: null, ...o,
}); // prettier-ignore

describe('buildReport', () => {
  it('writes the post', () => {
    expect(
      buildReport(
        form({ heading: 'East', pin: [43.644681, -79.523449], video: 'https://youtu.be/x' }),
        TAG,
      ),
    ).toBe(
      `🚧 Crew removing lane #${TAG}\nWhere: Bloor St W & Islington Ave\nHeading: East\nWhen: 2026-10-14 07:30\nGPS: 43.64468,-79.52345\nhttps://youtu.be/x`,
    );
  });

  it('leaves out empty optional lines, and marks missing required ones', () => {
    expect(buildReport(form({ where: '  ', when: '' }), TAG)).toBe(
      `🚧 Crew removing lane #${TAG}\nWhere: …\nWhen: …`,
    );
  });

  it('writes what the site reads back: a post from the form lands on the map', () => {
    const text = buildReport(form({ heading: 'East', pin: [43.64468, -79.52345] }), TAG);
    const f = parseFields(text);
    expect(f).toMatchObject({
      where: 'Bloor St W & Islington Ave',
      heading: 'East',
      what: 'Crew removing lane',
      coords: [43.64468, -79.52345],
    });
    expect(f.when?.toISOString()).toBe('2026-10-14T11:30:00.000Z');
    expect(hasTag({ record: { text } }, TAG.toLowerCase())).toBe(true);
  });
});

it('counts emoji as one character, as Bluesky does', () => {
  expect(graphemes('🚧 ok')).toBe(4);
});

it('opens Bluesky with the text filled in', () => {
  expect(composeUrl('a & b')).toBe('https://bsky.app/intent/compose?text=a%20%26%20b');
});
