// The app's layout: header, the two tabs, the tab bar, and the dialogs. Features do the rest.
import { useEffect, useRef } from 'react';
import { InfoTab } from '../features/info/InfoTab.tsx';
import { ReportDialog } from '../features/report-form/ReportDialog.tsx';
import { AppProvider } from './AppState.tsx';
import { useApp } from './appContext.ts';
import { DemoBanner, Header, TabBar, Toast } from './Chrome.tsx';
import { MapTab } from './MapTab.tsx';
import { useHashRoute } from './useHashRoute.ts';
import s from './App.module.css';

function Shell() {
  const route = useHashRoute();
  const { demo, reports, works, trustedSources, select } = useApp();

  // A shared #map/<id> link: select it once the data has loaded.
  const handled = useRef<string | null>(null);
  useEffect(() => {
    if (route.tab !== 'map' || !route.id || handled.current === route.id) return;
    const found =
      reports.some((r) => r.report.id === route.id) || works.some((w) => w.work.id === route.id);
    if (!found) return; // data not loaded yet: this runs again when it arrives
    handled.current = route.id;
    select(route.id, 'link');
  }, [route, reports, works, select]);

  return (
    <div className={`${s.app} ${demo ? s.demo : ''}`}>
      {demo && <DemoBanner />}
      <Header tab={route.tab} />
      <main className={s.main}>
        <section className={s.panel} hidden={route.tab !== 'map'} aria-label="Map" id="panel-map">
          <MapTab visible={route.tab === 'map'} />
        </section>
        <section
          className={s.panel}
          hidden={route.tab !== 'info'}
          aria-label="Rights and info"
          id="panel-info"
        >
          <InfoTab
            trustedSources={trustedSources}
            sectionId={route.tab === 'info' ? route.id : null}
          />
        </section>
      </main>
      <TabBar tab={route.tab} />
      <ReportDialog />
      <Toast />
    </div>
  );
}

export function App({ demo = false }: { demo?: boolean }) {
  return (
    <AppProvider demo={demo}>
      <Shell />
    </AppProvider>
  );
}
