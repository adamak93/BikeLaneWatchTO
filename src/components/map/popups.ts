/* The HTML inside map popups. The map draws popups outside React, so these build HTML strings:
 * every value from outside goes through esc(), and the tests check that it does.
 */
import { fmtEventShort, type SiteEvent } from '../content/events.ts';
import { cityWorkDates, cityWorkLink, cityWorkPill, shorten } from '../../utils/cityWork.ts';
import { PILL, statusOf, titleOf } from '../../utils/reports.ts';
import { fmtDay, permitLine, WORKS_STATUS, worksLinks, type Work } from '../../utils/works.ts';
import { esc, relTime } from '../../shared/core.ts';
import { pillClass } from '../ui/Pill.tsx';
import type { Permit, Report } from '../../shared/types.ts';

const outLink = (href: string, label: string) =>
  `<a href="${esc(href)}" target="_blank" rel="noopener">${esc(label)}</a>`;

export function reportPopup(r: Report, now = Date.now()) {
  const st = statusOf(r, now);
  const label = st === 'expired' ? '' : PILL[st].label;
  return `<div class="pop-t">${esc(titleOf(r))}</div><div>${esc(label)} · ${esc(relTime(r.when, now))}</div>`;
}

export function worksPopup(w: Work) {
  const k = WORKS_STATUS[w.status];
  const line = permitLine(w);
  const when = line
    ? `<div class="small muted">${esc(line)}</div>`
    : w.start
      ? `<div class="small muted">Since ${esc(fmtDay(w.start))}</div>`
      : '';
  const links = worksLinks(w)
    .map((l) => outLink(l.href, `${l.label} ↗`))
    .join(' · ');
  return `<div class="pop-t"><span class="${pillClass(k.pillKind)}">${esc(k.pill)}</span></div><div>${esc(w.title)}</div>${when}${links}`;
}

export function cityWorkPopup(w: Permit, now = Date.now()) {
  return (
    `<div class="pop-t"><span class="${pillClass('city')}">${esc(cityWorkPill(w, now))}</span></div>` +
    `<div>${esc(w.title)}</div><div class="small">${esc(shorten(w.details || '', 140))}</div>` +
    `<div class="small muted">City permit: ${esc(cityWorkDates(w))}</div>${outLink(cityWorkLink(w), 'City map ↗')}`
  );
}

export function eventPopup(e: SiteEvent) {
  return (
    `<div class="pop-t"><span class="${pillClass('event')}">Event</span></div><div><b>${esc(e.title)}</b></div>` +
    `<div>${esc(fmtEventShort(e))}</div><div class="small muted">${esc(e.place)}</div>` +
    `<a href="/#${esc(e.section)}">Details →</a>`
  );
}
