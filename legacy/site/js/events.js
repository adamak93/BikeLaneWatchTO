/* Events (content/events/*.md, listed in content/events/list.txt): cards in "Upcoming events" on
 * the landing page, a banner on every tab for the soonest one, and a pin on the map for each.
 * Each event shows until its own end time; with none left, the whole block disappears.
 */
import { esc } from './shared/core.js';
import { $, cssVar, store } from './lib/dom.js';
import { parse, render, eventOf, fmtEventShort } from './content/markdown.js';
import { state } from './state.js';
import { highlight } from './map/sheet.js';
import VectorMap from './map/vector-map.js';

const DIR = '/content/events/';
let all = []; // every listed event that loaded, whether or not it's over yet

/** "2026-10-30-critical-mass.md" lines from list.txt (# starts a comment). Pure, so tools/check.mjs uses it too. */
export const listedFiles = (text) => text.split('\n').map((l) => l.replace(/#.*/, '').trim()).filter(Boolean);

async function fetchText(path) {
  const r = await fetch(path);
  // A missing file comes back as the page itself (Cloudflare's single-page-app fallback).
  if (!r.ok || /text\/html/.test(r.headers.get('content-type') || '')) throw new Error(`${path}: not found`);
  return r.text();
}

async function loadEvents() {
  let files;
  try { files = listedFiles(await fetchText(`${DIR}list.txt`)); } catch (e) { console.warn(e.message); return []; }
  const loaded = await Promise.all(files.map(async (f) => {
    try {
      const { section, problems } = parse(await fetchText(DIR + f), `content/events/${f}`);
      if (problems.length) console.warn(`Content problems (run npm run check):\n${problems.join('\n')}`);
      const ev = eventOf(section);
      if (!ev) { console.warn(`content/events/${f}: incomplete settings, so it isn't shown (run npm run check)`); return null; }
      if (!ev.coords && ev.at) ev.coords = await VectorMap.findIntersection(...ev.at).catch(() => null); // `at: Walmer Rd & Lowther Ave`, found offline
      return { ...ev, sectionData: section };
    } catch (e) { console.warn(e.message); return null; }
  }));
  return loaded.filter(Boolean).sort((a, b) => a.starts - b.starts || a.ends - b.ends);
}

/** Small card for the map's side panel, one per event. */
export function eventCards() {
  return state.events.map((ev) => `
    <article class="card item event" data-id="${esc(ev.id)}">
      <div class="i-top"><div><span class="pill pill-event">${esc(ev.kind)}</span><div class="i-title">${esc(ev.title)}</div></div></div>
      <div class="i-meta"><span><b>${esc(fmtEventShort(ev))}</b></span><span>${esc(ev.place)}</span></div>
      <div class="i-actions">
        ${ev.coords ? `<button class="btn btn-ghost btn-sm" data-fly="${esc(ev.id)}">📍 Map</button>` : ''}
        <a class="btn btn-ghost btn-sm" href="/#${esc(ev.section)}">Details</a>
      </div>
    </article>`).join('');
}

function draw() {
  const now = Date.now();
  state.events = all.filter((ev) => ev.ends > now);
  document.body.classList.toggle('has-event', state.events.length > 0);

  // Landing page: "Upcoming events", or nothing at all.
  $('#events-block').hidden = !state.events.length;
  $('#events-list').innerHTML = state.events.map((ev) => `<div class="event">${render(ev.sectionData, 'event')}</div>`).join('');

  // Banner: the soonest event this visitor hasn't closed (remembered per event, in this browser only).
  const ev = state.events.find((e) => !store.get(`banner:closed:${e.id}`, false));
  const banner = $('#event-banner');
  banner.hidden = !ev;
  if (ev) {
    $('#event-banner-text').textContent = ev.banner;
    $('#event-banner-text').href = `/#${ev.section}`;
    $('#event-banner-text').dataset.icon = ev.icon || '🚲';
    $('#event-banner-close').onclick = () => { store.set(`banner:closed:${ev.id}`, true); draw(); };
  }

  // Map pins, on top of everything else.
  state.map.clearLayer('event');
  const color = cssVar('--event');
  for (const e of state.events) {
    if (!e.coords) continue;
    e.line = state.map.marker('event', e.coords, { shape: 'pin', fill: color, glyph: e.icon, title: e.title })
      .bindTooltip(`${e.title} · ${fmtEventShort(e)}`)
      .bindPopup(() => `<div class="pop-t"><span class="pill pill-event">${esc(e.kind)}</span></div><div><b>${esc(e.title)}</b></div><div>${esc(fmtEventShort(e))}</div><div class="small muted">${esc(e.place)}</div><a href="/#${esc(e.section)}">Details →</a>`)
      .on('click', () => highlight(e.id));
  }
}

/** Loads the events and keeps them current. `onChange` redraws the lists that show event cards. */
export async function startEvents(onChange) {
  all = await loadEvents();
  const update = () => {
    draw();
    onChange();
    // Redraw when the next event ends, even if the page stays open.
    const next = Math.min(...state.events.map((e) => e.ends - Date.now()));
    if (Number.isFinite(next)) setTimeout(update, Math.min(next + 1000, 2 ** 31 - 1));
  };
  update();
}
