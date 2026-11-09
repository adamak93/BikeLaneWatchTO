/* The map's report list: the pull-up sheet on phones, the sidebar on desktop. */
import { $, $$, store } from '../lib/dom.js';
import { state } from '../state.js';

/**
 * Phones: the sheet follows a finger dragged up or down on its handle, then settles open or closed
 * (by where it was let go, or by a flick). A tap opens and closes it.
 */
export function enableSheetSwipe(isWide) {
  const sh = $('#sheet'), handle = $('#sheet-toggle');
  const PEEK = 68; // the handle's height, shown while closed (map.css)
  let drag = null, draggedAt = -1e9;
  handle.addEventListener('click', (e) => { if (!isWide() && e.timeStamp - draggedAt > 400) toggleSheet(); });
  handle.addEventListener('pointerdown', (e) => {
    if (isWide() || (e.pointerType === 'mouse' && e.button !== 0)) return;
    const closedY = sh.offsetHeight - PEEK;
    drag = { id: e.pointerId, y0: e.clientY, base: sh.classList.contains('open') ? 0 : closedY, closedY, y: 0, t: e.timeStamp, v: 0, moved: false };
  });
  handle.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dy = e.clientY - drag.y0;
    if (!drag.moved && Math.abs(dy) < 6) return; // still a tap
    if (!drag.moved) { drag.moved = true; handle.setPointerCapture(e.pointerId); sh.classList.add('dragging'); }
    const y = Math.min(drag.closedY, Math.max(0, drag.base + dy));
    drag.v = (y - drag.y) / Math.max(1, e.timeStamp - drag.t); // px/ms, + is downward
    Object.assign(drag, { y, t: e.timeStamp });
    sh.style.transform = `translateY(${y}px)`;
  });
  const end = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag; drag = null;
    if (!d.moved) return; // a tap: the click handler toggles it
    sh.classList.remove('dragging');
    sh.style.transform = '';
    toggleSheet(Math.abs(d.v) > 0.4 ? d.v < 0 : d.y < d.closedY / 2);
    // Ignore the click that follows a drag, so it doesn't toggle the sheet straight back.
    draggedAt = e.timeStamp;
  };
  handle.addEventListener('pointerup', end);
  handle.addEventListener('pointercancel', end);
}

export function toggleSheet(open) {
  const sh = $('#sheet');
  const o = open ?? !sh.classList.contains('open');
  sh.classList.toggle('open', o);
  $('#sheet-toggle').setAttribute('aria-expanded', o);
}

let focusedId = null;
/** After the list is redrawn, marks the selected card again (without scrolling). */
export function restoreHighlight() {
  if (focusedId) document.querySelector(`[data-id="${CSS.escape(focusedId)}"]`)?.classList.add('focused');
}

/** Marks a card in the list as selected and scrolls the list to it. */
export function highlight(id) {
  focusedId = id;
  $$('.focused').forEach((e) => e.classList.remove('focused'));
  const el = document.querySelector(`[data-id="${CSS.escape(id)}"]`);
  if (!el) return;
  const group = el.closest('details');
  if (group && !group.open) group.open = true; // a City work card in the closed list
  el.classList.add('focused');
  const list = el.closest('#sightings');
  // Scroll only the list itself: scrollIntoView would also shift the clipped map panel on phones.
  if (list) list.scrollTo({ top: el.offsetTop - list.offsetTop - 8, behavior: 'smooth' });
  else el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

/** Keeps the "Unverified" and "Cameras" buttons in step with the visitor's choices. */
export function syncToggles() {
  $$('[data-toggle]').forEach((b) => b.setAttribute('aria-pressed', !!state.prefs[b.dataset.toggle]));
}

export function setPref(name, on) {
  state.prefs[name] = on;
  store.set(`pref:${name}`, on);
  syncToggles();
}
