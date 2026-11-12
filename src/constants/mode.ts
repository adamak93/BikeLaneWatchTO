/* How this visit runs, decided once when the page opens (ported from site/js/state.js). */
import { CONFIG } from './config'

/** ?demo: sample data, with a warning banner. Links inside the site keep ?demo (see SiteLink). */
export const DEMO = new URLSearchParams(location.search).has('demo')

/** Live crew reports and removal work. Off: the map shows only the lanes at risk, City work and cameras. */
export const LIVE = CONFIG.SHOW_LIVE || DEMO
