import { useEffect, useRef, useState } from 'react';
import type { Marker } from '../../components/map/overlays.ts';
import { VectorMap } from '../../components/map/vector-map.ts';
import type { LatLng } from '../../shared/types.ts';
import { Button } from '../../components/ui/Button.tsx';
import { cssVar } from '../../styles/theme.ts';

interface Props {
  /** The dialog is open (the small map can only measure itself then) */
  open: boolean;
  /** Where to start: the main map's view, so the visitor starts where they were looking */
  start: () => { center: LatLng; zoom: number };
  pin: LatLng | null;
  onPin: (ll: LatLng) => void;
}

/** A small map in the report form: tap it, or use "Use my location", to drop a pin. */
export function PinPicker({ open, start, pin, onPin }: Props) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<VectorMap | null>(null);
  const marker = useRef<Marker | null>(null);
  const onPinRef = useRef(onPin);
  const [status, setStatus] = useState('or tap the map');

  useEffect(() => {
    onPinRef.current = onPin;
  }, [onPin]);

  // Created the first time the dialog opens, then kept (with its pin) for the next report.
  useEffect(() => {
    if (!open || !el.current) return;
    if (!map.current) {
      const { center, zoom } = start();
      map.current = new VectorMap(el.current, {
        center,
        zoom: Math.max(zoom, 14),
        label: 'Tap to place the report location',
      });
      map.current.on('click', (e) => onPinRef.current(e.latlng));
    }
    const t = setTimeout(() => map.current?.invalidateSize(), 50);
    return () => clearTimeout(t);
  }, [open, start]);

  useEffect(() => () => map.current?.destroy(), []);

  useEffect(() => {
    if (!pin || !map.current) return;
    if (marker.current) marker.current.setLatLng(pin);
    else
      marker.current = map.current.marker('pin', pin, {
        shape: 'pin',
        fill: cssVar('crew'),
        title: 'Report location',
      });
  }, [pin]);

  const useMyLocation = () => {
    if (!navigator.geolocation) {
      setStatus('Location not supported');
      return;
    }
    setStatus('Locating…');
    navigator.geolocation.getCurrentPosition(
      (p) => {
        const ll: LatLng = [p.coords.latitude, p.coords.longitude];
        onPin(ll);
        map.current?.flyTo(ll, 17);
      },
      () => setStatus('Location unavailable'),
      { enableHighAccuracy: true, timeout: 10000 },
    );
  };

  return (
    <div className="pin">
      <div id="pin-map" ref={el} />
      <div className="pin-row">
        <Button type="button" variant="ghost" size="sm" onClick={useMyLocation}>
          📍 Use my location
        </Button>
        <span className="muted small">
          {pin ? `📍 ${pin[0].toFixed(5)}, ${pin[1].toFixed(5)}` : status}
        </span>
      </div>
    </div>
  );
}
