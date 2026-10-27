import { describe, expect, it } from 'vitest';
import { toItem } from './core.ts';
import { reportStatus, sourceStatus, workPeriod, workStatus } from './sources.ts';
import { reportPost } from './testing/posts.ts';
import type { Source } from './types.ts';

const at = (iso: string) => Date.parse(iso);
const NOON = at('2026-10-20T16:00:00Z'); // noon in Toronto

describe('reportStatus', () => {
  const report = (when: string, verifiedBy: string[] = [], cleared = false) => ({
    ...toItem(reportPost, { verifiedBy, cleared }),
    when,
  });

  it('shows unconfirmed reports as unverified, not hidden', () => {
    expect(reportStatus(report('2026-10-20T15:00:00Z'), 6, NOON)).toBe('unverified');
  });

  it('confirms a report a trusted source verified', () => {
    expect(reportStatus(report('2026-10-20T15:00:00Z', ['x']), 6, NOON)).toBe('confirmed');
  });

  it('expires a report after the report window', () => {
    expect(reportStatus(report('2026-10-20T09:59:00Z', ['x']), 6, NOON)).toBe('expired');
    expect(reportStatus(report('2026-10-20T10:01:00Z', ['x']), 6, NOON)).toBe('confirmed');
  });

  it('treats a confirmed report about the future as upcoming', () => {
    expect(reportStatus(report('2026-10-21T16:00:00Z', ['x']), 6, NOON)).toBe('upcoming');
  });

  it('shows cleared reports as cleared', () => {
    expect(reportStatus(report('2026-10-20T15:00:00Z', ['x'], true), 6, NOON)).toBe('cleared');
  });
});

describe('work status: nothing claims more than its source', () => {
  const src = (
    kind: Source['kind'],
    start: string | null,
    end: string | null,
    extra = {},
  ): Source => ({
    kind,
    label: kind,
    url: null,
    asOf: '2026-10-13',
    start,
    end,
    ...extra,
  });

  it('a City permit in its dates is only "permit active", never "confirmed"', () => {
    const permit = src('city-permit', '2026-10-13T04:01:00Z', '2026-11-18T04:59:00Z');
    expect(sourceStatus(permit, NOON)).toBe('permit');
  });

  it('an MTO notice in its dates is a notice', () => {
    expect(sourceStatus(src('mto', '2026-10-13', null), NOON)).toBe('notice');
  });

  it('organizers confirm', () => {
    expect(sourceStatus(src('organizers', '2026-10-13', null), NOON)).toBe('confirmed');
  });

  it('future starts are scheduled; past ends and dropped permits have ended', () => {
    expect(sourceStatus(src('mto', '2026-10-21', null), NOON)).toBe('scheduled');
    expect(sourceStatus(src('organizers', '2026-10-01', '2026-10-19'), NOON)).toBe('ended');
    expect(
      sourceStatus(src('city-permit', '2026-10-13T04:01:00Z', null, { dropped: true }), NOON),
    ).toBe('ended');
  });

  it('compares whole days in Toronto time', () => {
    // 11 pm on Oct 20 in Toronto is already Oct 21 in UTC; an entry ending Oct 20 hasn't ended yet.
    expect(sourceStatus(src('mto', '2026-10-13', '2026-10-20'), at('2026-10-21T03:00:00Z'))).toBe(
      'notice',
    );
  });

  it('takes the strongest status any source supports', () => {
    const work = {
      sources: [src('city-permit', '2026-10-13T04:01:00Z', null), src('mto', '2026-10-13', null)],
    };
    expect(workStatus(work, NOON)).toBe('notice');
  });

  it('spans the earliest start and latest end', () => {
    const work = {
      sources: [
        src('mto', '2026-10-13', '2026-11-01'),
        src('city-permit', '2026-10-15', '2026-11-18'),
      ],
    };
    expect(workPeriod(work)).toEqual({ start: '2026-10-13', end: '2026-11-18' });
  });
});
