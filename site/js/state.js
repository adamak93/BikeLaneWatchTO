/* What the page currently knows and what the visitor chose. Modules read and update `state` directly;
 * whoever changes something calls the matching render function (see live.js).
 */
import { CONFIG } from '../config.js';
import { store } from './lib/dom.js';

export const C = CONFIG;
export const TAG = C.HASHTAG.replace(/^#/, '');
export const DEMO = new URLSearchParams(location.search).has('demo');
/** Live crew reports and removal work. Off: the map shows only the lanes at risk (and cameras). */
export const LIVE = C.SHOW_LIVE !== false || DEMO;

export const state = {
  items: [],           // crew reports from Bluesky
  trustedSources: [],  // [{ handle, avatar }]
  permits: [],         // latest City permits from /api/status
  works: [],           // removal work: City permits + content/map/removal-work.yml, placed on the street network
  cityWork: [],        // other City permits on the at-risk streets (water mains, repaving…), in the City's words
  cams: [],            // City traffic cameras
  events: [],          // events that haven't ended yet, soonest first (js/events.js)
  markers: new Map(),  // report id → map marker
  map: null,           // the main VectorMap
  prefs: { pending: store.get('pref:pending', false), cams: store.get('pref:cams', false) },
};
