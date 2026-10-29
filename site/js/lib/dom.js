/* Small browser helpers used across the site: element lookup, saved preferences, toasts and sharing. */

export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const cssVar = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
export const isWide = () => matchMedia('(min-width: 900px)').matches;

/** localStorage that never throws (private mode, blocked storage). Only for this visitor's own preferences. */
export const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } },
};

let toastTimer;
export function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2200);
}

/** A shareable link to a tab or item on this site, without ?demo. */
export const linkTo = (hash) => `${location.origin}${location.pathname}${location.search.replace(/[?&]demo\b[^&]*/, '')}#${hash}`;

export async function share(title, url, text = '') {
  if (navigator.share) { try { await navigator.share({ title, text, url }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(url); toast('Link copied'); } catch { prompt('Copy this link:', url); }
}
