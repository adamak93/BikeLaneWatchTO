// Provides the state several features share: the live data with statuses, which item is selected,
// toasts and the report form. Features read it with useApp() (appContext.ts); nothing else is global.
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { config } from '../shared/config.ts';
import { reportStatus, workStatus, WORK_STATUS } from '../shared/sources.ts';
import type { LatLng } from '../shared/types.ts';
import { AppContext, type AppState, type Focus } from './appContext.ts';
import { useLiveData } from './data/useLiveData.ts';

/** Re-renders every minute, so reports expire and "x min ago" stays right. */
function useNow(ms = 60e3) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

export function AppProvider({ demo, children }: { demo: boolean; children: ReactNode }) {
  const [toast, setToast] = useState<AppState['toast']>(null);
  const notify = useCallback((text: string) => setToast((t) => ({ text, n: (t?.n ?? 0) + 1 })), []);
  const live = useLiveData({ demo, notify });
  const now = useNow();

  const [focus, setFocus] = useState<Focus | null>(null);
  const select = useCallback(
    (id: string, from: Focus['from']) => setFocus((f) => ({ id, from, n: (f?.n ?? 0) + 1 })),
    [],
  );
  const [hoverId, setHover] = useState<string | null>(null);
  const [reportOpenedAt, setReportOpenedAt] = useState<number | null>(null);
  const setReportOpen = useCallback(
    (open: boolean) => setReportOpenedAt(open ? Date.now() : null),
    [],
  );
  const mapView = useRef<(() => { center: LatLng; zoom: number }) | null>(null);

  const reports = useMemo(
    () =>
      live.reports.flatMap((report) => {
        const status = reportStatus(report, config.REPORT_HOURS, now);
        return status === 'expired' ? [] : [{ report, status }];
      }),
    [live.reports, now],
  );
  const works = useMemo(
    () =>
      live.works
        .map((work) => ({ work, status: workStatus(work, now) }))
        // Hand-entered works disappear once they've ended; ended City permits stay a while (60 days).
        .filter(
          (w) =>
            WORK_STATUS[w.status].current || w.work.sources.some((s) => s.kind === 'city-permit'),
        ),
    [live.works, now],
  );

  const value: AppState = {
    demo,
    now,
    reports,
    works,
    trustedSources: live.trustedSources,
    loaded: live.loaded,
    error: live.error,
    focus,
    select,
    hoverId,
    setHover,
    toast,
    notify,
    reportOpenedAt,
    setReportOpen,
    mapView,
  };
  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}
