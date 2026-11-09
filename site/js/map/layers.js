/* The map's hand-made layers, from content/map/layers.json: content/map/lanes.yml (lanes at risk and
 * removed) and removal-work.yml (removal work entered by hand), placed on the streets at deploy by
 * tools/build-content.mjs. Editors change the .yml files in the CMS or on GitHub; nothing here needs editing.
 */
import { esc, safeUrl } from '../shared/core.js';
import { state } from '../state.js';
import { fmtDay } from './works.js';

let loading = null;
/** The layers file, loaded once. If it's missing, the map still works, just without these layers. */
export function loadLayers() {
  loading ||= fetch('/content/map/layers.json')
    .then((r) => {
      // A missing file comes back as the page itself (Cloudflare's single-page-app fallback).
      if (!r.ok || !/json/.test(r.headers.get('content-type') || '')) throw new Error(`HTTP ${r.status}`);
      return r.json();
    })
    .catch((e) => { console.warn('content/map/layers.json failed to load', e); return { lanes: [], removalWork: [] }; });
  return loading;
}

const LANE = {
  'at-risk': { pill: '<span class="pill pill-risk">Lane at risk</span>', tip: 'Lane at risk' },
  removed: { pill: '<span class="pill pill-removed">Lane removed</span>', tip: 'Lane removed' },
};
const stretch = (l) => (l.from ? `${l.street}: ${l.from} to ${l.to}` : l.street);

/** Draws the lanes at risk (amber) and removed (dashed red), under everything else. */
export async function drawLanes() {
  const { lanes = [] } = await loadLayers();
  const { map } = state;
  map.clearLayer('lanes');
  for (const l of lanes) {
    const k = LANE[l.status] || LANE['at-risk'];
    const source = safeUrl(l.source);
    const popup = () => `<div class="pop-t">${k.pill}</div><div>${esc(stretch(l))}</div>`
      + `${l.status === 'removed' && l.since ? `<div class="small muted">Removed ${esc(fmtDay(l.since))}</div>` : ''}`
      + `${l.note ? `<div class="small">${esc(l.note)}</div>` : ''}`
      + `${source ? `<a href="${esc(source)}" target="_blank" rel="noopener">Source ↗</a>` : ''}`;
    for (const line of l.lines) map.polyline('lanes', line, { className: `vm-lane vm-${l.status}` }).bindTooltip(`${k.tip}: ${stretch(l)}`).bindPopup(popup);
  }
  document.body.classList.toggle('has-removed', lanes.some((l) => l.status === 'removed'));
}
