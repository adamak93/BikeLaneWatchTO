// The Map tab: the map, its key, the "Report crew" button and the list of works and reports.
import { MapView } from '../features/map/MapView.tsx';
import { ReportsSheet } from '../features/reports/ReportsSheet.tsx';
import { useApp } from './appContext.ts';
import s from './MapTab.module.css';

export function MapTab({ visible }: { visible: boolean }) {
  const { reports, works, focus, hoverId, select, setReportOpen, mapView } = useApp();
  return (
    <div className={s.tab}>
      <MapView
        className={s.map}
        reports={reports}
        works={works}
        focus={focus}
        hoverId={hoverId}
        visible={visible}
        onSelect={(id) => select(id, 'map')}
        viewRef={mapView}
      />
      <div className={s.key} aria-hidden="true">
        <span>
          <i className={s.kWorks} />
          Removal work
        </span>
        <span>
          <i className={s.kThreat} />
          Lanes at risk
        </span>
        <span>
          <i className={s.kBike} />
          Bike lanes
        </span>
      </div>
      <button type="button" className={s.fab} onClick={() => setReportOpen(true)}>
        ＋ Report crew
      </button>
      <ReportsSheet />
    </div>
  );
}
