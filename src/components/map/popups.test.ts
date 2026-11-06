/* Popups are the one place the site builds HTML from outside text, so check it's all escaped. */
import { describe, expect, it } from 'vitest';
import { demoCityWork, demoReports } from '../../utils/demo.ts';
import type { Work } from '../../utils/works.ts';
import { cityWorkPopup, eventPopup, reportPopup, worksPopup } from './popups.ts';

const EVIL = '<img src=x onerror="alert(1)">';
const hasRawMarkup = (html: string) => html.includes('<img') || html.includes('onerror="');

describe('map popups', () => {
  it('escape a report', () => {
    const r = { ...demoReports()[0]!, where: EVIL };
    expect(hasRawMarkup(reportPopup(r))).toBe(false);
    expect(reportPopup(r)).toContain('&lt;img');
  });

  it('escape removal work, and only link to safe URLs', () => {
    const w: Work = {
      id: 'w',
      title: EVIL,
      street: 's',
      from: 'a',
      to: 'b',
      details: EVIL,
      start: '2026-10-13',
      end: null,
      status: 'active',
      latlngs: [],
      permit: null,
      contractor: null,
      permitUrl: null,
      newsUrl: 'https://news.example/?a="b"',
    };
    const html = worksPopup(w);
    expect(hasRawMarkup(html)).toBe(false);
    expect(html).toContain('href="https://news.example/?a=&quot;b&quot;"');
  });

  it('escape City work', () => {
    expect(hasRawMarkup(cityWorkPopup({ ...demoCityWork()[0]!, title: EVIL, details: EVIL }))).toBe(
      false,
    );
  });

  it('escape events', () => {
    const ev = {
      id: 'event-x',
      section: 'x',
      title: EVIL,
      place: EVIL,
      starts: new Date(),
      ride: null,
      ends: new Date(),
      at: null,
      coords: null,
      link: null,
      linkLabel: '',
      banner: '',
    };
    expect(hasRawMarkup(eventPopup(ev))).toBe(false);
  });
});
