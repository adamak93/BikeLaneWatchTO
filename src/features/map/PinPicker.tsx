// A small map for picking a point (the report form's location). Tap to place the pin.
import { useEffect, useRef } from 'react';
import type { LatLng } from '../../shared/types.ts';
import { VectorMap, type Marker } from './vector-map.js';
import s from './PinPicker.module.css';

export function PinPicker({
  center,
  zoom,
  value,
  onChange,
  visible,
  flyTo,
}: {
  center: LatLng;
  zoom: number;
  value: LatLng | null;
  onChange: (ll: LatLng) => void;
  /** The form's dialog is open, so the map can size itself. */
  visible: boolean;
  /** Zoom in on this point when it changes (after "Use my location"). */
  flyTo?: LatLng | null;
}) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<VectorMap | null>(null);
  const pin = useRef<Marker | null>(null);
  const onChangeRef = useRef(onChange);
  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    const node = el.current!;
    const m = new VectorMap(node, { center, zoom, label: 'Tap to place the report location' });
    m.on('click', (e) => onChangeRef.current(e.latlng));
    map.current = m;
    return () => {
      node.replaceChildren();
      map.current = null;
      pin.current = null;
    };
    // The starting view only matters when the map is created.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Move (or place) the pin when the value changes.
  useEffect(() => {
    const m = map.current;
    if (!m || !value) return;
    if (pin.current) pin.current.setLatLng(value);
    else {
      const fill = getComputedStyle(document.documentElement).getPropertyValue('--crew').trim();
      pin.current = m.marker('pin', value, { shape: 'pin', fill, title: 'Report location' });
    }
  }, [value]);

  useEffect(() => {
    if (flyTo) map.current?.flyTo(flyTo, 17);
  }, [flyTo]);

  useEffect(() => {
    if (!visible) return;
    const t = setTimeout(() => {
      map.current?.invalidateSize();
      map.current?.setView(center, zoom);
    }, 50);
    return () => clearTimeout(t);
    // Re-centre each time the form opens, on wherever the main map is.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  // The renderer positions its own element absolutely, so it sits inside a sized wrapper.
  return (
    <div className={s.pin}>
      <div ref={el} data-testid="pin-map" />
    </div>
  );
}
