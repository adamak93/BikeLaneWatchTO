/* Live data, only when crew reports are on (config SHOW_LIVE, or ?demo):
 *  • /api/status from the site's Cloudflare Worker (worker/index.js), refreshed on a timer.
 *    If it's missing or stale, the page reads Bluesky directly instead.
 *  • Crew reports: public Bluesky posts tagged #HASHTAG, verified when a trusted source reposts them.
 *  • Removal work: City permits (via the Worker) + config.ACTIVE_WORKS.
 */
import { esc } from './shared/core.js';
import { create as createBluesky } from './shared/bsky.js';
import { $, toast } from './lib/dom.js';
import { C, DEMO, state } from './state.js';
import { demoItems, demoPermits, demoTrustedSources } from './demo.js';
import { geocode } from './map/geocode.js';
import { renderMarkers, visible } from './map/reports.js';
import { loadWorks } from './map/works.js';
import { renderList } from './map/list.js';
import { setPref } from './map/sheet.js';
import { applyFocus } from './router.js';

const { resolveTrustedSources, loadItems } = createBluesky(C);

export function renderAll() {
  renderList();
  renderMarkers();
}

/** Places removal work on the map again, then redraws the list. */
function reloadWorks() {
  loadWorks().then((current) => { if (current) { renderList(); applyFocus(); } });
}

// "How reports are verified" on the info tab lists the trusted sources.
function setTrustedSources(list) {
  state.trustedSources = list;
  $('#mod-list').innerHTML = list.length
    ? list.map((m) => `<a class="mod" href="https://bsky.app/profile/${esc(m.handle)}" target="_blank" rel="noopener">${m.avatar ? `<img src="${esc(m.avatar)}" alt="">` : '<i></i>'}@${esc(m.handle)}</a>`).join('')
    : '<span class="muted small">No trusted sources set up yet.</span>';
}

async function loadStatus() {
  try {
    const r = await fetch('api/status', { cache: 'no-cache' });
    return r.ok ? await r.json() : null;
  } catch { return null; }
}
// The Worker saves at least every 15 min (reports) and 60 min (permits); older means it's stuck.
const fresh = (part, minutes) => part?.data && Date.now() - Date.parse(part.checked) < minutes * 60e3;
const revive = (s) => ({ ...s, created: new Date(s.created), when: new Date(s.when) });

let loading = false;
let permitsChanged = null;
async function refresh() {
  if (loading) return;
  loading = true;
  try {
    if (DEMO) state.items = demoItems();
    else {
      const st = await loadStatus();
      if (fresh(st?.permits, 120) && st.permits.changed !== permitsChanged) {
        permitsChanged = st.permits.changed;
        state.permits = st.permits.data.works;
        reloadWorks();
      }
      if (fresh(st?.bluesky, 20)) {
        const b = st.bluesky.data;
        state.items = b.items.map(revive);
        if (!state.trustedSources.length) setTrustedSources(b.trustedSources);
        if (b.searchFailed) toast("Couldn't reach Bluesky search");
      } else { // no Worker (local dev) or it's behind: read Bluesky from this browser
        if (!state.trustedSources.length) setTrustedSources(await resolveTrustedSources());
        const { list, searchFailed } = await loadItems(state.trustedSources);
        state.items = list.filter((s) => s.kind !== 'live'); // livestream posts: feature parked on the feature/live-tab branch
        if (searchFailed) toast("Couldn't reach Bluesky search");
      }
    }
    renderAll();
    applyFocus();
    geocodeMissing();
  } catch (e) {
    console.error(e);
    $('#sheet-summary').textContent = "Couldn't load reports. Retrying soon.";
  } finally { loading = false; }
}

let geocoding = false;
async function geocodeMissing() {
  if (geocoding) return;
  geocoding = true;
  for (const s of state.items.filter((x) => !x.coords && x.where && visible(x)).slice(0, 15)) {
    const g = await geocode(s.where);
    if (g) { s.coords = g.coords; s.approx = g.approx; renderAll(); }
  }
  geocoding = false;
  applyFocus();
}

export function setPending(on) {
  setPref('pending', on);
  renderAll();
  geocodeMissing();
}

export async function startLive() {
  reloadWorks();
  if (DEMO) { setTrustedSources(demoTrustedSources()); state.permits = demoPermits(); reloadWorks(); }
  await refresh();
  setInterval(() => { if (!document.hidden) refresh(); }, C.REFRESH_SECONDS * 1000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
}
