/* Tabs and deep links, as real paths (see js/lib/paths.js). The server answers every page path with
 * index.html, and this shows the right tab. Clicks on links to the site's own pages change the URL
 * with history.pushState instead of reloading, so switching tabs stays instant. Old #hash links
 * (#map, #info/removals, #cam/123…) are rewritten to the matching path when the page opens them.
 */
import { $ } from './lib/dom.js';
import { TAB_PATHS, isPagePath, pathFromHash } from './lib/paths.js';
import { C, LIVE, state } from './state.js';
import { highlight } from './map/sheet.js';
import { findAny, focusOnMap, frameAtRisk } from './map/view.js';
import { openCam } from './map/cameras.js';

const TABS = Object.keys(TAB_PATHS);
const TITLES = { involved: '', map: 'Map', info: 'Rights & info' };
let currentTab = 'involved';
let pendingFocus = null; // a /map/<id> waiting for its report to load
let contentReady = Promise.resolve();

export const getTab = () => currentTab;
/** Section links can only scroll once the content files have loaded. */
export function setContentReady(p) { contentReady = p; }

/** Goes to a page of this site without reloading. Keeps ?demo. */
export function navigate(to, { replace = false } = {}) {
  const url = new URL(to, location.href);
  if (!url.search) url.search = location.search;
  history[replace ? 'replaceState' : 'pushState'](null, '', url.pathname + url.search + url.hash);
  route();
}

export function route() {
  const legacy = location.hash && pathFromHash(location.hash);
  if (legacy) { navigate(legacy, { replace: true }); return; }
  if (!isPagePath(location.pathname)) { navigate('/' + location.hash, { replace: true }); return; }

  const [first, second] = location.pathname.split('/').filter(Boolean).map(decodeURIComponent);
  const section = decodeURIComponent(location.hash.slice(1));
  if (first === 'cam') { showTab('map'); if (second) openCam(second); return; }
  showTab(first === 'map' || first === 'info' ? first : 'involved');
  if (currentTab !== 'map') {
    pendingFocus = null;
    if (section) contentReady.then(() => requestAnimationFrame(() => document.getElementById(section)?.scrollIntoView({ block: 'start' })));
    return;
  }
  pendingFocus = second ? { tab: currentTab, id: second } : null;
  applyFocus();
}

function showTab(tab) {
  currentTab = tab;
  for (const t of TABS) {
    $(`#panel-${t}`).hidden = t !== tab;
    $(`#tab-${t}`).setAttribute('aria-selected', t === tab);
  }
  document.title = TITLES[tab] ? `${TITLES[tab]} · ${C.SITE_NAME}` : C.SITE_NAME;
  if (tab === 'map') requestAnimationFrame(() => { state.map.invalidateSize(); if (!LIVE && !state.map.userMoved) frameAtRisk(); });
}

/** Shows the report or stretch a /map/<id> link points to, once it has loaded. */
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

/** Plain clicks on links to this site's pages navigate in place. New-tab clicks and other links are left alone. */
export function wireLinks() {
  document.addEventListener('click', (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = e.target.closest('a[href]');
    if (!a || a.target === '_blank' || a.hasAttribute('download') || a.hasAttribute('data-reload')) return; // data-reload: a real page load (leaves ?demo)
    const href = a.getAttribute('href');
    const url = new URL((href.startsWith('#') && pathFromHash(href)) || href, location.href);
    if (url.origin !== location.origin || !isPagePath(url.pathname)) return;
    e.preventDefault();
    navigate(url.pathname + url.search + url.hash);
  });
  window.addEventListener('popstate', route); // back/forward, and #section links
}
