/* The self-hosted Toronto map. Plain TypeScript with no React, so it's quick while dragging and could be
 * used anywhere. React code uses it through components/map/MapView.tsx. */
export { VectorMap, type MapEvents, type VectorMapOptions } from './VectorMap'
export { loadBasemap, project, unproject } from './basemap'
export { findIntersection, streetBetween } from './streets'
export type { FitOptions } from './camera'
export type { Line, LineOptions, Marker, MarkerOptions, Overlay, PopupContent } from './overlays'
