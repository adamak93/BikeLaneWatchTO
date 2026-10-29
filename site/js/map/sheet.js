/* The map's report list: the pull-up sheet on phones, the sidebar on desktop. */
import { $, $$, store } from '../lib/dom.js';
import { state } from '../state.js';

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
