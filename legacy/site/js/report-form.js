/* "Report a crew": builds the Bluesky post from the form, with an optional pin dropped on a small map.
 * Nothing is sent from here: the post opens in Bluesky's own composer (or an email, if TIPS_EMAIL is set).
 */
import { toLocalInput } from './shared/core.js';
import VectorMap from './map/vector-map.js';
import { $, $$, cssVar, toast } from './lib/dom.js';
import { C, TAG, state } from './state.js';

let pinMap; let pinMarker; let pin = null;

const graphemes = (s) => (window.Intl?.Segmenter ? [...new Intl.Segmenter().segment(s)].length : [...s].length);

function buildReport() {
  const v = (id) => $(id).value.trim();
  const lines = [`🚧 ${v('#r-what')} #${TAG}`, `Where: ${v('#r-where') || '…'}`];
  if (v('#r-heading')) lines.push(`Heading: ${v('#r-heading')}`);
  lines.push(`When: ${v('#r-when').replace('T', ' ') || '…'}`);
  if (pin) lines.push(`GPS: ${pin[0].toFixed(5)},${pin[1].toFixed(5)}`);
  if (v('#r-video')) lines.push(v('#r-video'));
  return lines.join('\n');
}
const updatePreview = () => { $('#r-preview').value = buildReport(); };

function postToBluesky(text) {
  if (graphemes(text) > 300) { toast('Too long for Bluesky (300 characters)'); return; }
  window.open(`https://bsky.app/intent/compose?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
}

function locate(onDone, readout) {
  if (!navigator.geolocation) { readout.textContent = 'Location not supported'; return; }
  readout.textContent = 'Locating…';
  navigator.geolocation.getCurrentPosition(
    (p) => onDone([p.coords.latitude, p.coords.longitude]),
    () => { readout.textContent = 'Location unavailable'; },
    { enableHighAccuracy: true, timeout: 10000 },
  );
}

function setPin(ll) {
  pin = ll;
  if (pinMarker) pinMarker.setLatLng(ll);
  else pinMarker = pinMap.marker('pin', ll, { shape: 'pin', fill: cssVar('--crew'), title: 'Report location' });
  $('#pin-readout').textContent = `📍 ${ll[0].toFixed(5)}, ${ll[1].toFixed(5)}`;
  updatePreview();
}

export function openReport() {
  $('#r-when').value = toLocalInput(new Date());
  $('#report-dialog').showModal();
  if (!pinMap) {
    pinMap = new VectorMap($('#pin-map'), { center: state.map.getCenter(), zoom: Math.max(state.map.getZoom(), 14), label: 'Tap to place the report location' });
    pinMap.on('click', (e) => setPin(e.latlng));
  }
  setTimeout(() => pinMap.invalidateSize(), 50);
  updatePreview();
}

export function wireReportForm() {
  const form = $('#report-form');
  $$('input, select', form).forEach((el) => el.addEventListener('input', updatePreview));
  form.addEventListener('submit', (e) => { e.preventDefault(); postToBluesky(buildReport()); });
  $('#use-location').addEventListener('click', () => locate((ll) => { setPin(ll); pinMap.flyTo(ll, 17); }, $('#pin-readout')));
  $('[data-copy]', form).addEventListener('click', () => {
    navigator.clipboard?.writeText(buildReport()).then(() => toast('Copied'), () => toast('Copy failed'));
  });
  const tip = $('[data-tip]', form);
  if (C.TIPS_EMAIL) tip.hidden = false;
  tip.addEventListener('click', () => {
    tip.href = `mailto:${C.TIPS_EMAIL}?subject=${encodeURIComponent('Bike Lane Watch tip')}&body=${encodeURIComponent(`${buildReport()}\n\n(Attach photos or video.)`)}`;
  });
}
