/* Regular City work on the at-risk streets (water mains, utilities, repaving…), from the City's
 * road-restriction permits (RoDARS), found by the Worker. Shown so people who see a closed bike lane
 * can check what the work is before assuming it's a removal. Always in the City's own words: we
 * don't claim any of it is or isn't a removal, because a removal worded unusually would land here too.
 */
import { esc, safeUrl } from '../shared/core.js';
import { $, cssVar } from '../lib/dom.js';
import { DEMO, state } from '../state.js';
import { loadStatus, fresh } from '../status.js';
import { demoCityWork } from '../demo.js';
import { fmtDay } from './works.js';
import { highlight, restoreHighlight } from './sheet.js';

const CITY_MAP = 'https://www.toronto.ca/services-payments/streets-parking-transportation/road-restrictions-closures/restrictions-map/';
const started = (w) => !w.start || Date.parse(w.start) <= Date.now();
const ended = (w) => w.end && Date.parse(w.end) < Date.now();
const dates = (w) => `${w.start ? fmtDay(w.start) : ''}${w.end ? ` – ${fmtDay(w.end)}` : ''}`;
const pill = (w) => `<span class="pill pill-city">${started(w) ? 'City work' : `City work · starts ${esc(fmtDay(w.start))}`}</span>`;
const short = (s, n) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

function draw() {
  const { map } = state;
  map.clearLayer('city');
  for (const w of state.cityWork) {
    const popup = () => `<div class="pop-t">${pill(w)}</div><div>${esc(w.title)}</div><div class="small">${esc(short(w.details || '', 90))}</div><div class="small muted">City permit: ${esc(dates(w))}</div><a href="${esc(safeUrl(w.source) || CITY_MAP)}" target="_blank" rel="noopener">City map ↗</a>`;
    const tip = `City work: ${w.title}`;
    const className = `vm-city${started(w) ? '' : ' vm-planned'}`;
    w.line = w.latlngs.length > 1
      ? map.polyline('city', w.latlngs, { className })
      : map.marker('city', w.latlngs[0], { className, r: 6, fill: cssVar('--city'), fillOpacity: 0.5 });
    w.line.bindTooltip(tip).bindPopup(popup).on('click', () => highlight(w.id));
  }
}

export function cityWorkCard(w) {
  return `
    <article class="card item city" data-id="${esc(w.id)}">
      <div class="i-top"><div>${pill(w)}<div class="i-title">${esc(w.title)}</div></div></div>
      <div class="i-by">City permit: ${esc(dates(w))}</div>
      ${w.details || w.contractor ? `<button type="button" class="more-btn" data-more aria-expanded="false">Show more</button>
      <div class="more" hidden>${w.details ? `<p class="small">${esc(w.details)}</p>` : ''}${w.contractor ? `<div class="i-by">Contractor: ${esc(w.contractor)}</div>` : ''}</div>` : ''}
      <div class="i-actions">
        <button class="btn btn-ghost btn-sm" data-fly="${esc(w.id)}">📍 Map</button>
        <a class="btn btn-ghost btn-sm" href="${esc(safeUrl(w.source) || CITY_MAP)}" target="_blank" rel="noopener">City map ↗</a>
      </div>
    </article>`;
}

// "Show more" on a City work card shows the permit's description and contractor (hidden at first, to keep the list short).
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-more]');
  if (!b) return;
  const p = b.nextElementSibling;
  p.hidden = !p.hidden;
  b.setAttribute('aria-expanded', !p.hidden);
  b.textContent = p.hidden ? 'Show more' : 'Show less';
});

// Whether the visitor opened the City work list, so it stays open when the list is redrawn.
let cityOpen = false;
document.addEventListener('toggle', (e) => { if (e.target.classList?.contains('city-group')) cityOpen = e.target.open; }, true);

/** The City work cards in a list that opens and closes (closed at first), for the report list. Empty when there's none. */
export function cityWorkSection() {
  if (!state.cityWork.length) return '';
  return `<details class="city-group"${cityOpen ? ' open' : ''}><summary class="list-head">City work on these streets (${state.cityWork.length})</summary>`
    + `<div class="city-cards"><p class="small muted list-note">From the City's road permits (RoDARS), in the City's own words.</p>${state.cityWork.map(cityWorkCard).join('')}</div></details>`;
}

/** Loads City work now and every 10 minutes. `onChange` redraws whatever list shows it. */
export async function startCityWork(onChange) {
  const load = async () => {
    let list = null;
    if (DEMO) list = demoCityWork();
    else {
      const st = await loadStatus();
      if (fresh(st?.permits, 120)) list = st.permits.data.cityWork || [];
    }
    if (!list) return; // no Worker (local dev) or it's behind: keep what's shown
    state.cityWork = list.filter((w) => w.latlngs?.length && !ended(w));
    draw();
    onChange();
  };
  await load();
  setInterval(() => { if (!document.hidden) load(); }, 10 * 60e3);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) load(); });
}

/** While crew reports are off, the City work list goes under the note in the map's side panel. */
export function renderQuietList() {
  $('#city-work').innerHTML = cityWorkSection();
  restoreHighlight();
}
