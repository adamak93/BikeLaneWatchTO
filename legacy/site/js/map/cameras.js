/* City of Toronto traffic cameras: the list is in cameras.json, the images load live from the City. */
import { esc, fmtTime } from '../shared/core.js';
import { $, cssVar, share, linkTo } from '../lib/dom.js';
import { state } from '../state.js';
import { setPref } from './sheet.js';
import { flyTo } from './view.js';

const CAM_IMG = (id) => `https://opendata.toronto.ca/transportation/tmc/rescucameraimages/CameraImages/loc${id}.jpg?t=${Math.floor(Date.now() / 60000)}`;

export async function loadCams() {
  try {
    const d = await (await fetch('/cameras.json')).json();
    state.cams = d.cameras.map(([id, lat, lng, name]) => ({ id, lat, lng, name }));
  } catch (e) { console.warn('cameras.json failed', e); }
}

let drawn = false;
export function setCamLayer(on) {
  setPref('cams', on);
  const { map } = state;
  if (on && !drawn && state.cams.length) {
    drawn = true;
    const color = cssVar('--cam');
    for (const c of state.cams) {
      map.marker('cams', [c.lat, c.lng], { r: 5, fill: color, stroke: color, strokeWidth: 2, fillOpacity: 0.6 })
        .bindTooltip(c.name)
        .bindPopup(() => `<div class="pop-t">📷 ${esc(c.name)}</div><img class="pop-img" src="${CAM_IMG(c.id)}" alt="Traffic camera at ${esc(c.name)}"><a href="/cam/${c.id}">Open larger →</a>`);
    }
  }
  map.setLayerVisible('cams', on);
}

export function refreshCamImages() {
  const big = $('#cam-img');
  if ($('#cam-dialog').open && big.dataset.id) { big.src = CAM_IMG(big.dataset.id); $('#cam-time').textContent = `Refreshed ${fmtTime(new Date())}`; }
}

export function openCam(id) {
  const c = state.cams.find((x) => String(x.id) === String(id));
  if (!c) return;
  $('#cam-title').textContent = `📷 ${c.name}`;
  const img = $('#cam-img');
  img.dataset.id = c.id; img.src = CAM_IMG(c.id); img.alt = `Traffic camera at ${c.name}`;
  $('#cam-time').textContent = `Refreshed ${fmtTime(new Date())}`;
  $('#cam-map').onclick = () => { $('#cam-dialog').close(); setCamLayer(true); setTimeout(() => flyTo([c.lat, c.lng], 17), 50); };
  $('#cam-share').onclick = () => share(`Traffic camera: ${c.name}`, linkTo(`/cam/${c.id}`));
  if (!$('#cam-dialog').open) $('#cam-dialog').showModal();
}

export function wireCameras() {
  // Closing a camera opened from /cam/<id> leaves you on the map, which is already showing.
  $('#cam-dialog').addEventListener('close', () => { if (location.pathname.startsWith('/cam/')) history.replaceState(null, '', `/map${location.search}`); });
  setInterval(() => { if (!document.hidden && $('#cam-dialog').open) refreshCamImages(); }, 60000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshCamImages(); });
}
