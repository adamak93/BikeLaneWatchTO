/* Removal work: City permits (from the Worker) plus content/map/removal-work.yml (entered by hand), placed on the street network,
 * drawn as hazard stripes and listed as cards.
 */
import { esc, safeUrl, toLocalInput, torontoToDate } from '../shared/core.js';
import VectorMap from './vector-map.js';
import { state } from '../state.js';
import { highlight } from './sheet.js';
import { loadLayers } from './layers.js';

// Dates are 'YYYY-MM-DD' (config.js) or ISO timestamps (City permits).
const dayOf = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(v) ? torontoToDate(v, '12:00') : new Date(v));
/** "Tue, Oct 13", with the year when it isn't this year. */
export function fmtDay(v) {
  if (!v) return '';
  const d = dayOf(v);
  const otherYear = d.getFullYear() !== new Date().getFullYear();
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto', weekday: 'short', month: 'short', day: 'numeric', ...(otherYear && { year: 'numeric' }) }).format(d);
}
const sameStretch = (a, b) => {
  const n = (x) => String(x || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  return n(a.street) === n(b.street) && [n(a.from), n(a.to)].sort().join('|') === [n(b.from), n(b.to)].sort().join('|');
};
const todayToronto = () => toLocalInput(new Date()).slice(0, 10);

function worksStatus(w) {
  if (!w.permit) { // content/map/removal-work.yml: whole days
    const today = todayToronto();
    return w.end && w.end < today ? 'ended' : w.start && w.start > today ? 'planned' : 'active';
  }
  const now = Date.now();
  if (w.status === 'ended' || (w.end && Date.parse(w.end) < now)) return 'ended';
  return w.start && Date.parse(w.start) > now ? 'planned' : 'active';
}

const WORKS = {
  active: { pill: '<span class="pill pill-works">🚧 Removal underway</span>', line: 'vm-works', when: (w) => (w.start ? `since ${fmtDay(w.start)}` : '') },
  planned: { pill: '<span class="pill pill-planned">🚧 Scheduled</span>', line: 'vm-works vm-planned', when: (w) => `starts ${fmtDay(w.start)}` },
  ended: { pill: '<span class="pill pill-cleared">Permit ended</span>', line: 'vm-ended', when: (w) => (w.end ? `ended ${fmtDay(w.end)}` : '') },
};
const permitLine = (w) => (w.permit ? `City permit${w.start ? `: ${fmtDay(w.start)}${w.end ? ` – ${fmtDay(w.end)}` : ''}` : ''}${w.contractor ? ` · ${w.contractor}` : ''}` : '');
const worksLinks = (w) => [[safeUrl(w.news || (!w.permit && w.source)), 'Source'], [w.permit && safeUrl(w.source), 'City permit']].filter(([u]) => u);

let generation = 0;
/** Rebuilds state.works and redraws the stripes. Resolves false if a newer call (fresh permits) took over. */
export async function loadWorks() {
  const gen = ++generation;
  // Already placed on the streets at deploy (tools/build-content.mjs), so they arrive with their line.
  const manual = ((await loadLayers()).removalWork || []).map(({ lines, ...w }) => ({ ...w, latlngs: lines[0] }));
  // A hand-entered stretch that matches a City permit becomes one entry: the permit's dates and
  // shape, plus the hand-written details and news link.
  const merged = state.permits.map((p) => {
    const m = manual.find((w) => sameStretch(w, p));
    return m ? { ...p, details: m.details || p.details, news: m.source, title: m.title || p.title } : p;
  });
  const all = [...merged, ...manual.filter((w) => !state.permits.some((p) => sameStretch(w, p)))];
  const placed = await Promise.all(all.map(async (w) => {
    const status = worksStatus(w);
    if (status === 'ended' && !w.permit) return null; // hand-entered work just disappears after `end`
    const latlngs = w.latlngs?.length > 1 ? w.latlngs : await VectorMap.streetBetween(w.street, w.from, w.to).catch(() => null);
    if (!latlngs) { console.warn('Removal work: could not find', `${w.street} between ${w.from} and ${w.to}`); return null; }
    return { ...w, status, latlngs };
  }));
  if (gen !== generation) return false;

  const order = { active: 0, planned: 1, ended: 2 };
  state.works = placed.filter(Boolean).sort((a, b) => order[a.status] - order[b.status]);
  const { map } = state;
  map.clearLayer('works');
  for (const w of state.works) {
    const k = WORKS[w.status];
    w.line = map.polyline('works', w.latlngs, { className: k.line })
      .bindTooltip(`${w.status === 'ended' ? '' : '🚧 '}${w.title}`)
      .bindPopup(() => `<div class="pop-t">${k.pill}</div><div>${esc(w.title)}</div>${permitLine(w) ? `<div class="small muted">${esc(permitLine(w))}</div>` : w.start ? `<div class="small muted">Since ${esc(fmtDay(w.start))}</div>` : ''}${worksLinks(w).map(([href, label]) => `<a href="${esc(href)}" target="_blank" rel="noopener">${label} ↗</a>`).join(' · ')}`)
      .on('click', () => highlight(w.id));
  }
  return true;
}

export function worksCard(w) {
  const k = WORKS[w.status];
  return `
    <article class="card item works ${w.status}" data-id="${esc(w.id)}">
      <div class="i-top"><div>${k.pill}<div class="i-title">${esc(w.title)}</div></div><span class="small muted">${esc(k.when(w))}</span></div>
      ${w.details ? `<p class="small">${esc(w.details)}</p>` : ''}
      ${permitLine(w) ? `<div class="i-by">${esc(permitLine(w))}</div>` : ''}
      <div class="i-actions">
        <button class="btn btn-ghost btn-sm" data-fly="${esc(w.id)}">📍 Map</button>
        <button class="btn btn-ghost btn-sm" data-share="map" data-id="${esc(w.id)}">Share</button>
        ${worksLinks(w).map(([href, label]) => `<a class="btn btn-ghost btn-sm" href="${esc(href)}" target="_blank" rel="noopener">${label} ↗</a>`).join('')}
      </div>
    </article>`;
}
