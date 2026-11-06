import { useEffect } from 'react';
import { useApp } from '../../app/AppContext.ts';
import { MapKey } from './MapKey.tsx';
import { MapView } from './MapView.tsx';
import { Sheet } from './Sheet.tsx';
import { Chip } from '../../components/ui/Chip.tsx';

/** The map, its key and buttons, and the list of what's on it. */
export function MapTab({ active }: { active: boolean }) {
  const { live, map, showPending, setShowPending, openReport } = useApp();

  // The map can't measure itself while its tab is hidden: resize it when the tab opens.
  useEffect(() => {
    if (!active || !map) return;
    const raf = requestAnimationFrame(() => {
      map.invalidateSize();
      if (!live) map.frameAtRisk(); // nothing else to fit the view to
    });
    return () => cancelAnimationFrame(raf);
  }, [active, map, live]);

  return (
    <section
      className="panel panel-map"
      id="panel-map"
      role="tabpanel"
      aria-labelledby="tab-map"
      hidden={!active}
    >
      <MapView />
      <MapKey />
      {live && (
        <>
          <div className="map-chips">
            <Chip
              className="pointer-events-auto"
              aria-pressed={showPending}
              onClick={() => setShowPending(!showPending)}
            >
              Unverified
            </Chip>
          </div>
          <button className="fab" onClick={openReport}>
            ＋ Report crew
          </button>
        </>
      )}
      <Sheet />
    </section>
  );
}
