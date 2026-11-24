/* Map settings. Where the map starts is in config.ts (MAP_CENTER, MAP_ZOOM). */
import type { LatLng } from '../types/geo'

export const BASEMAP_BASE = '/basemap/'
/** Added to the basemap URLs as ?v=. Change it after re-running tools/build-basemap.py so browsers fetch the new files. */
export const BASEMAP_VERSION = '2026-10-29'

/** Overlay layers, bottom to top: removed lanes, City work, removal work, cameras, reports, then the event pins. */
export const MAP_LAYERS = ['removed', 'city', 'works', 'cams', 'items', 'event'] as const
export type MapLayer = (typeof MAP_LAYERS)[number]

/** The lanes at risk, framed when there are no reports to fit: Bloor W in Etobicoke → Castle Frank, up to Davisville. */
export const AT_RISK_BOUNDS: LatLng[] = [[43.642, -79.54], [43.699, -79.364]]
