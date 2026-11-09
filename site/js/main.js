/* Bike Lane Watch TO: starts the page. No accounts, no database.
 *
 *   content/*.md        all the words (loaded into index.html's [data-content] placeholders)
 *   js/router.js        tabs and deep links
 *   js/map/*            the map tab: map, reports, removal work, City work, cameras, the report list
 *   js/live.js          live data (crew reports, City permits), only when SHOW_LIVE is on
 *   js/events.js        events (content/events/): banner, map pins and cards, each until it ends
 *   js/report-form.js   "Report a crew"
 *   js/shared/*         code the Cloudflare Worker uses too
 */
import { $, $$, isWide, linkTo, share } from './lib/dom.js';
import { TAB_PATHS } from './lib/paths.js';
import { C, DEMO, LIVE, TAG, state } from './state.js';
import { loadContent } from './content/load.js';
import { route, getTab, setContentReady, applyFocus, wireLinks } from './router.js';
import { initMap, findAny, focusOnMap, overlayFor } from './map/view.js';
import { drawLanes } from './map/layers.js';
import { enableSheetSwipe, highlight, syncToggles } from './map/sheet.js';
import { titleOf } from './map/reports.js';
import { loadCams, setCamLayer, wireCameras } from './map/cameras.js';
import { startCityWork, renderQuietList } from './map/city-work.js';
import { renderList } from './map/list.js';
import { openReport, wireReportForm } from './report-form.js';
import { startEvents, eventCards } from './events.js';

function wire() {
  $$('[data-site-name]').forEach((e) => { e.textContent = C.SITE_NAME; });
  document.title = C.SITE_NAME;
  $$('[data-tag-link]').forEach((a) => { a.textContent = `#${TAG}`; a.href = `https://bsky.app/hashtag/${encodeURIComponent(TAG)}`; a.target = '_blank'; a.rel = 'noopener'; });
  syncToggles();

  $('#share-site').addEventListener('click', () => share(C.SITE_NAME, linkTo(TAB_PATHS[getTab()]), "Help keep Toronto's bike lanes: volunteer, donate, see the lanes at risk and know your rights."));
  enableSheetSwipe(isWide);

  // Buttons inside rendered cards and lists are wired here, once, by their data-* attribute.
  document.addEventListener('click', async (e) => {
    const t = e.target;
    const fly = t.closest('[data-fly]');
    if (fly) { const s = findAny(fly.dataset.fly); if (s) focusOnMap(s); return; }
    const sh = t.closest('[data-share]');
    if (sh) {
      const s = findAny(sh.dataset.id);
      if (s) share(s.latlngs ? `🚧 Bike lane removal underway: ${s.title}` : `Bike lane crew: ${titleOf(s)}`, linkTo(`/${sh.dataset.share}/${encodeURIComponent(s.id)}`));
      return;
    }
    const tg = t.closest('[data-toggle]');
    if (tg) {
      if (tg.dataset.toggle === 'cams') setCamLayer(!state.prefs.cams);
      else (await import('./live.js')).setPending(!state.prefs.pending);
      return;
    }
    if (t.closest('[data-action="report"]')) { openReport(); return; }
    if (t.closest('[data-show-pending]')) { (await import('./live.js')).setPending(true); return; }
    const close = t.closest('[data-close]'); if (close) close.closest('dialog')?.close();
  });
  $$('dialog').forEach((d) => d.addEventListener('click', (e) => { if (e.target === d) d.close(); }));

  // Desktop: hovering a card highlights its marker, clicking it flies the map there.
  const list = $('#sightings');
  list.addEventListener('mouseover', (e) => { const c = e.target.closest('[data-id]'); if (c) overlayFor(c.dataset.id)?.openTooltip(); });
  list.addEventListener('mouseout', (e) => { const c = e.target.closest('[data-id]'); if (c && !c.contains(e.relatedTarget)) overlayFor(c.dataset.id)?.closeTooltip(); });
  list.addEventListener('click', (e) => {
    if (!isWide() || e.target.closest('a, button, summary')) return;
    const c = e.target.closest('[data-id]');
    const s = c && findAny(c.dataset.id);
    if (s) { highlight(s.id); focusOnMap(s); }
  });

  wireReportForm();
  wireCameras();
  wireLinks();
}

async function main() {
  if (DEMO) { // never let sample data pass for real reports
    document.body.insertAdjacentHTML('afterbegin', '<div class="demo-banner" role="alert">SAMPLE DATA: not real reports · <a href="/" data-reload>Live site</a></div>');
    document.body.classList.add('is-demo');
  }
  if (!LIVE) { // only the lanes at risk and cameras: no reports, no removal works, nothing read from Bluesky
    document.body.classList.add('no-live');
    state.prefs.pending = false;
    $('#sheet-summary').textContent = 'Lanes at risk and City work';
  }
  wire();
  initMap();
  drawLanes(); // lanes at risk and removed (content/map/lanes.yml)
  // Events (content/events/): cards, banner and map pins, each until it ends.
  const events = startEvents(() => {
    if (LIVE) renderList(); else $('#map-event').innerHTML = eventCards();
    applyFocus();
  });
  setContentReady(Promise.all([loadContent(), events])); // section links (/#critical-mass) scroll once both have loaded
  route();
  const camsReady = loadCams().then(() => { if (state.prefs.cams) setCamLayer(true); if (location.pathname.startsWith('/cam/')) route(); });
  // City work shows with or without live reports: in the report list when it's on, under the note when it's off.
  startCityWork(() => { if (LIVE) renderList(); else renderQuietList(); applyFocus(); });
  if (LIVE) await (await import('./live.js')).startLive();
  await camsReady;
}

main();
