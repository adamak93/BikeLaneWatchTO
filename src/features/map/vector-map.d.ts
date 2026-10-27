// Types for vector-map.js: only the parts the app uses. Keep in step if MapView starts using more.
import type { LatLng } from '../../shared/types.ts';

export interface MarkerOptions {
  r?: number;
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
  fillOpacity?: number;
  dash?: string | null;
  shape?: 'pin' | 'me';
  title?: string;
  className?: string;
}

export interface LineOptions {
  className?: string;
  title?: string;
}

/** A point marker or a line: both support popups, tooltips and click handlers. */
export interface Overlay {
  latlng: LatLng;
  bindPopup(content: string | (() => string)): this;
  bindTooltip(text: string): this;
  openPopup(): this;
  closePopup(): this;
  openTooltip(): this;
  closeTooltip(): this;
  on(event: 'click', fn: (o: this) => void): this;
  remove(): void;
}

export interface Marker extends Overlay {
  setLatLng(ll: LatLng): this;
  getLatLng(): LatLng;
}

export interface FitOptions {
  padding?: [number, number];
  paddingTopLeft?: [number, number];
  paddingBottomRight?: [number, number];
  maxZoom?: number;
}

export interface VectorMapOptions {
  center?: LatLng;
  zoom?: number;
  /** Show the ◎ "my location" button. */
  locate?: boolean;
  /** The map's accessible name. */
  label?: string;
}

export declare class VectorMap {
  constructor(el: HTMLElement, opts?: VectorMapOptions);
  /** True once the person has panned, zoomed or used the location button. */
  userMoved: boolean;
  layer(name: string): unknown;
  marker(layer: string, latlng: LatLng, opts?: MarkerOptions): Marker;
  polyline(layer: string, latlngs: LatLng[], opts?: LineOptions): Overlay;
  clearLayer(name: string): void;
  setLayerVisible(name: string, on: boolean): void;
  setView(latlng: LatLng, zoom?: number): this;
  flyTo(latlng: LatLng, zoom?: number): this;
  fitBounds(latlngs: LatLng[], opts?: FitOptions): this;
  getCenter(): LatLng;
  getZoom(): number;
  invalidateSize(): void;
  closePopup(): void;
  on(event: 'click', fn: (e: { latlng: LatLng }) => void): this;

  /** Loads the basemap (map/core.json, then map/streets.json) once, for every map on the page. */
  static load(base?: string, version?: string): Promise<void>;
  /** Offline geocoding: where two streets cross, or null. */
  static findIntersection(a: string, b: string): Promise<LatLng | null>;
  /** Points along `street` between its crossings with `from` and `to`, or null. */
  static streetBetween(street: string, from: string, to: string): Promise<LatLng[] | null>;
}
