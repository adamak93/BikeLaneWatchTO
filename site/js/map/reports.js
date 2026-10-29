/* Crew reports from Bluesky: their status, their markers on the map and their cards in the list. */
import { esc, safeUrl, fmtDate, relTime } from '../shared/core.js';
import { cssVar, isWide } from '../lib/dom.js';
import { C, state } from '../state.js';
import { highlight } from './sheet.js';

export function statusOf(s) {
  const age = Date.now() - s.when.getTime();
  if (age > C.EXPIRE_HOURS * 3600e3) return 'expired';
  if (s.cleared) return 'cleared';
  if (!s.verified) return 'pending';
  return age < -30 * 60e3 ? 'upcoming' : 'active';
}
export const visible = (s) => { const st = statusOf(s); return st !== 'expired' && (st !== 'pending' || state.prefs.pending); };

const firstLine = (t) => (t || '').replace(/#\w+/g, '').replace(/https?:\/\/\S+/g, '').replace(/🔴|🚧/g, '').split('\n').map((x) => x.trim()).find(Boolean) || '';
export function titleOf(s) {
  if (s.where) return s.where;
  const l = firstLine(s.text);
  return l ? (l.length > 70 ? `${l.slice(0, 68)}…` : l) : 'Location not given';
}

const PILL = {
  active: ['pill-verified', 'Verified'], upcoming: ['pill-upcoming', 'Verified · upcoming'], pending: ['pill-pending', 'Unverified'],
  cleared: ['pill-cleared', 'Cleared'],
};
const pill = (st) => `<span class="pill ${PILL[st][0]}">${PILL[st][1]}</span>`;

export function renderMarkers() {
  const { map, markers } = state;
  map.clearLayer('items');
  markers.clear();
  const pts = [];
  for (const s of state.items.filter(visible)) {
    if (!s.coords) continue;
    const st = statusOf(s);
    const color = st === 'pending' || st === 'cleared' ? cssVar('--pending') : cssVar('--crew');
    const m = map.marker('items', s.coords, {
      r: st === 'pending' ? 9 : 12, fill: color, stroke: color, strokeWidth: 3,
      fillOpacity: st === 'pending' ? 0.15 : st === 'cleared' ? 0.35 : 0.85, dash: st === 'pending' ? '4 4' : null,
    }).bindPopup(`<div class="pop-t">${esc(titleOf(s))}</div><div>${PILL[st][1]} · ${esc(relTime(s.when))}</div>`);
    m.bindTooltip(titleOf(s));
    m.on('click', () => highlight(s.id));
    markers.set(s.id, m);
    pts.push(s.coords);
  }
  if (pts.length) state.works.filter((w) => w.status === 'active').forEach((w) => pts.push(...w.latlngs));
  if (pts.length && !map.userMoved) {
    const wide = isWide(); // mobile: keep markers clear of the chips and the peeking sheet
    map.fitBounds(pts, { paddingTopLeft: wide ? [60, 60] : [40, 70], paddingBottomRight: wide ? [60, 60] : [40, 100], maxZoom: 15 });
  }
}

export function reportCard(s) {
  const st = statusOf(s);
  const m = s.media;
  const imgs = m.images.slice(0, 4).map((i) => `<a href="${esc(safeUrl(i.full) || s.url)}" target="_blank" rel="noopener"><img src="${esc(i.thumb)}" alt="${esc(i.alt || 'Photo')}" loading="lazy"></a>`).join('');
  const vids = m.videos.map((v) => (v.thumb ? `<a class="play" href="${esc(v.url)}" target="_blank" rel="noopener"><img src="${esc(v.thumb)}" alt="Video" loading="lazy"></a>` : '')).join('');
  const links = m.links.slice(0, 2).map((l) => `<a class="small" href="${esc(l.uri)}" target="_blank" rel="noopener">🔗 ${esc(l.title || l.uri.replace(/^https?:\/\/(www\.)?/, '').slice(0, 50))}</a>`).join('');
  return `
    <article class="card item ${st}" data-id="${esc(s.id)}">
      <div class="i-top"><div>${pill(st)}<div class="i-title">${esc(titleOf(s))}</div></div><span class="small muted">${esc(relTime(s.when))}</span></div>
      <div class="i-meta">
        ${s.what ? `<span><b>${esc(s.what)}</b></span>` : ''}
        ${s.heading ? `<span>➡ <b>${esc(s.heading)}</b></span>` : ''}
        <span>${esc(fmtDate(s.when))}</span>
        ${s.approx ? '<span>📍 approx.</span>' : !s.coords ? '<span>📍 not mapped</span>' : ''}
      </div>
      ${imgs || vids ? `<div class="i-media">${imgs}${vids}</div>` : ''}
      ${links}
      ${s.notes.map((n) => `<div class="i-note"><b>@${esc(n.by)}:</b> ${esc(n.text)}</div>`).join('')}
      <div class="i-by">${s.verified ? `Verified by ${s.verifiedBy.map((h) => `@${esc(h)}`).join(', ')}` : `Unverified · posted by @${esc(s.author.handle)}`}</div>
      <div class="i-actions">
        ${s.coords ? `<button class="btn btn-ghost btn-sm" data-fly="${esc(s.id)}">📍 Map</button>` : ''}
        <button class="btn btn-ghost btn-sm" data-share="map" data-id="${esc(s.id)}">Share</button>
        <a class="btn btn-ghost btn-sm" href="${esc(s.url)}" target="_blank" rel="noopener">Post ↗</a>
      </div>
    </article>`;
}
