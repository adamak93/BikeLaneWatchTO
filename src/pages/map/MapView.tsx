import { useCallback, useEffect, useMemo, useState } from 'react';
import { useApp } from '../../app/AppContext.ts';
import { isVisible } from '../../utils/reports.ts';
import { MapController } from '../../components/map/controller.ts';
import type { LatLng } from '../../shared/types.ts';

/**
 * The main map. Creates one MapController for its element and redraws each layer when its data
 * changes. Tapping something on the map highlights its card in the list.
 */
export function MapView() {
  const { live, reports, works, cityWork, events, showPending, select, setMap } = useApp();
  const [ctrl, setCtrl] = useState<MapController | null>(null);

  // A ref callback, so the map is created once the element exists and destroyed when it goes away.
  const attach = useCallback(
    (el: HTMLDivElement | null) => {
      if (!el) return;
      const c = new MapController(el, { live });
      setCtrl(c);
      setMap(c);
      return () => {
        c.destroy();
        setMap(null);
      };
    },
    [live, setMap],
  );

  const shown = useMemo(
    () => reports.filter((r) => isVisible(r, showPending)),
    [reports, showPending],
  );

  useEffect(() => ctrl?.drawCityWork(cityWork, select), [ctrl, cityWork, select]);
  useEffect(() => ctrl?.drawWorks(works, select), [ctrl, works, select]);
  useEffect(() => ctrl?.drawEvents(events, select), [ctrl, events, select]);
  useEffect(() => {
    if (!ctrl) return;
    ctrl.drawReports(shown, select);
    // With reports on the map, frame them and the removals underway (until the visitor moves the map).
    const pts: LatLng[] = shown.flatMap((r) => (r.coords ? [r.coords] : []));
    if (pts.length)
      works.filter((w) => w.status === 'active').forEach((w) => pts.push(...w.latlngs));
    ctrl.fitAll(pts);
  }, [ctrl, shown, works, select]);

  return <div id="map-view" ref={attach} />;
}
