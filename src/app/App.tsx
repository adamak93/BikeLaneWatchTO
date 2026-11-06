/* The whole page. Owns the state every part shares (see AppContext.ts for what each piece means),
 * loads the data, and lays out the header, the three tabs, the dialogs and the toast.
 *
 *   src/app/use*.ts            loads data: crew reports, removal work, City work, events
 *   src/utils/                 shapes it (pure): report status, works merging, City work, paths
 *   src/pages/                 one folder per part of the page: involved/, map/, info/, report/
 *   src/components/map/        the SVG map and the controller React uses to draw on it
 *   src/components/content/    the words, from content/*.md
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { CONFIG } from '../config.ts';
import { cn } from '../utils/cn.ts';
import { isVisible } from '../utils/reports.ts';
import { useEvents } from './useEvents.ts';
import { useGeocoded } from './useGeocoded.ts';
import { useLiveData } from './useLiveData.ts';
import { useWorks } from './useWorks.ts';
import { InfoTab } from '../pages/info/InfoTab.tsx';
import { InvolvedTab } from '../pages/involved/InvolvedTab.tsx';
import { MapTab } from '../pages/map/MapTab.tsx';
import { ReportDialog } from '../pages/report/ReportDialog.tsx';
import { storage } from '../utils/storage.ts';
import type { Report } from '../shared/types.ts';
import type { MapController } from '../components/map/controller.ts';
import { AppContext, type AppValue } from './AppContext.ts';
import { DemoBanner } from '../components/popover/DemoBanner.tsx';
import { EventBanner } from '../components/popover/EventBanner.tsx';
import { Header } from '../components/nav/Header.tsx';
import { TabBar } from '../components/nav/TabBar.tsx';
import { useRouter } from './useRouter.ts';
import { useToast } from './useToast.ts';

const TITLES = { involved: '', map: 'Map', info: 'Rights & info' };

export interface AppProps {
  /** ?demo: sample data, never fetched */
  demo: boolean;
  /** Live crew reports and removal work. Defaults to CONFIG.SHOW_LIVE, and is always on with ?demo */
  live?: boolean;
}

export function App({ demo, live = CONFIG.SHOW_LIVE || demo }: AppProps) {
  const { loc, navigate } = useRouter();
  const { toast, notify } = useToast();

  const [showPending, setPending] = useState<boolean>(
    () => live && storage.get('pref:pending', false),
  );
  const setShowPending = useCallback((on: boolean) => {
    setPending(on);
    storage.set('pref:pending', on);
  }, []);

  const data = useLiveData({ live, demo, notify });
  const isShown = useCallback((r: Report) => isVisible(r, showPending), [showPending]);
  const reports = useGeocoded(data.reports, isShown);
  const works = useWorks(data.permits, live);
  const events = useEvents();

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [map, setMap] = useState<MapController | null>(null);

  const showOnMap = useCallback(
    (id: string) => {
      setSheetOpen(false);
      map?.focus(id);
    },
    [map],
  );

  /** Anything with an id the list or map can show. */
  const exists = useCallback(
    (id: string) =>
      reports.some((x) => x.id === id) ||
      works.some((x) => x.id === id) ||
      data.cityWork.some((x) => x.id === id) ||
      events.some((x) => x.id === id),
    [reports, works, data.cityWork, events],
  );

  // /map/<id>: show it once it has loaded (reports and permits arrive after the page does).
  // The map draws in its own effects, which run before this one, so anything with a place is on it.
  const [focusedVisit, setFocusedVisit] = useState(0);
  const wantsFocus = loc.tab === 'map' && loc.id && focusedVisit !== loc.visit;
  useEffect(() => {
    if (!wantsFocus || !loc.id || !map || !exists(loc.id)) return;
    // Wait a frame, so the map has its size after the tab opens.
    const raf = requestAnimationFrame(() => {
      showOnMap(loc.id!);
      setSelectedId(loc.id);
      setFocusedVisit(loc.visit);
    });
    return () => cancelAnimationFrame(raf);
  }, [wantsFocus, loc, map, exists, showOnMap]);

  // /info#legal-help, /#volunteer: scroll to the section.
  useEffect(() => {
    if (!loc.section) return;
    const raf = requestAnimationFrame(() =>
      document.getElementById(loc.section!)?.scrollIntoView({ block: 'start' }),
    );
    return () => cancelAnimationFrame(raf);
  }, [loc]);

  useEffect(() => {
    document.title = TITLES[loc.tab]
      ? `${TITLES[loc.tab]} · ${CONFIG.SITE_NAME}`
      : CONFIG.SITE_NAME;
  }, [loc.tab]);

  // The demo banner pushes the page down (src/styles/globals.css).
  useEffect(() => {
    document.body.classList.toggle('is-demo', demo);
  }, [demo]);

  const value = useMemo<AppValue>(
    () => ({
      live,
      demo,
      loc,
      navigate,
      reports,
      trustedSources: data.trustedSources,
      works,
      cityWork: data.cityWork,
      events,
      reportsLoaded: data.loaded,
      reportsFailed: data.failed,
      showPending,
      setShowPending,
      selectedId,
      select: setSelectedId,
      showOnMap,
      sheetOpen,
      setSheetOpen,
      map,
      setMap,
      openReport: () => setReportOpen(true),
      notify,
    }),
    [
      live,
      demo,
      loc,
      navigate,
      reports,
      data,
      works,
      events,
      showPending,
      setShowPending,
      selectedId,
      showOnMap,
      sheetOpen,
      map,
      notify,
    ],
  );

  return (
    <AppContext.Provider value={value}>
      {demo && <DemoBanner />}
      <Header />
      <EventBanner />
      <main>
        <InvolvedTab active={loc.tab === 'involved'} />
        <MapTab active={loc.tab === 'map'} />
        <InfoTab active={loc.tab === 'info'} />
      </main>
      <TabBar />
      {live && <ReportDialog open={reportOpen} onClose={() => setReportOpen(false)} />}
      <div className={cn('toast', toast.show && 'show')} role="status" aria-live="polite">
        {toast.msg}
      </div>
    </AppContext.Provider>
  );
}
