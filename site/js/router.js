/* Tabs and deep links, all in the URL hash:
 *   #involved (the landing tab, also when there's no hash), #map, #info
 *   #involved/<id>, #info/<id>   scroll to that section (ids are set in content/*.md)
 *   #map/<id>                    a report or stretch of work
 *   #cam/<id>                    a traffic camera
 */
import { $ } from './lib/dom.js';
import { LIVE, state } from './state.js';
import { highlight } from './map/sheet.js';
import { findAny, focusOnMap, frameAtRisk } from './map/view.js';
import { openCam } from './map/cameras.js';

const TABS = ['involved', 'map', 'info'];
let currentTab = 'involved';
let pendingFocus = null; // a #map/<id> waiting for its report to load
let contentReady = Promise.resolve();

export const getTab = () => currentTab;
/** Section links can only scroll once the content files have loaded. */
export function setContentReady(p) { contentReady = p; }

export function route() {
  let [tab, ...rest] = location.hash.slice(1).split('/');
  let id = rest.length ? decodeURIComponent(rest.join('/')) : null;
  if (tab === 'cam') { showTab('map'); if (id) openCam(id); return; }
  if (tab === 'info' && id === 'involved') { tab = 'involved'; id = null; } // old links to the info tab's Get involved section
  showTab(TABS.includes(tab) ? tab : 'involved');
  if (currentTab !== 'map') {
    pendingFocus = null;
    if (id) contentReady.then(() => requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ block: 'start' })));
    return;
  }
  pendingFocus = id ? { tab: currentTab, id } : null;
  applyFocus();
}

function showTab(tab) {
  currentTab = tab;
  for (const t of TABS) {
    $(`#panel-${t}`).hidden = t !== tab;
    $(`#tab-${t}`).setAttribute('aria-selected', t === tab);
  }
  if (tab === 'map') requestAnimationFrame(() => { state.map.invalidateSize(); if (!LIVE && !state.map.userMoved) frameAtRisk(); });
}

/** Shows the report or stretch a #map/<id> link points to, once it has loaded. */
export function applyFocus() {
  if (!pendingFocus) return;
  const s = findAny(pendingFocus.id);
  if (!s) return; // not loaded yet: called again after each refresh
  const { tab } = pendingFocus;
  pendingFocus = null;
  if (tab === 'map') {
    focusOnMap(s);
    highlight(s.id);
  }
}
