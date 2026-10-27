// Live data for the whole app: crew reports, removal works and the trusted sources.
//  • Polls the Worker's /api/status every REFRESH_SECONDS while the page is visible, and when it
//    becomes visible again. Stale or missing reports are read from Bluesky in the browser instead.
//  • Hand-entered works (content/works/) are merged with City permits and placed on the streets.
//  • Reports without coordinates get geocoded, a few at a time.
import { useCallback, useEffect, useRef, useState } from 'react';
import content from 'virtual:content';
import { createBluesky } from '../../shared/bsky.ts';
import { config } from '../../shared/config.ts';
import { reportStatus } from '../../shared/sources.ts';
import type { Report, StatusPayload, TrustedSource, Work } from '../../shared/types.ts';
import { mergeWorks } from '../../shared/works.ts';
import { geocode, placeWorks } from '../../features/map/geocode.ts';
import { DEMO_SOURCE, demoManualWorks, demoPermits, demoReports } from './demo.ts';
import { pickStatus, withChecked, workFromEntry } from './liveData.ts';

const GEOCODE_PER_PASS = 15;
const manualWorks = content.works.map(workFromEntry);

async function loadStatus(): Promise<StatusPayload | null> {
  try {
    const r = await fetch('api/status', { cache: 'no-cache' });
    return r.ok ? ((await r.json()) as StatusPayload) : null;
  } catch {
    return null;
  }
}

export interface LiveData {
  reports: Report[];
  works: Work[];
  trustedSources: TrustedSource[];
  /** False until the first load has finished. */
  loaded: boolean;
  error: string | null;
}

export function useLiveData({
  demo,
  notify,
}: {
  demo: boolean;
  notify: (msg: string) => void;
}): LiveData {
  const [reports, setReports] = useState<Report[]>([]);
  const [permits, setPermits] = useState<Work[] | null>(null);
  const [works, setWorks] = useState<Work[]>([]);
  const [trustedSources, setTrustedSources] = useState<TrustedSource[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const bsky = useRef(createBluesky(config));
  const sources = useRef<TrustedSource[]>([]);
  const busy = useRef(false);
  const notifyRef = useRef(notify);
  useEffect(() => {
    notifyRef.current = notify;
  }, [notify]);

  const refresh = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    try {
      if (demo) {
        sources.current = [DEMO_SOURCE];
        setTrustedSources(sources.current);
        setReports(demoReports());
        setPermits(demoPermits());
      } else {
        const fresh = pickStatus(await loadStatus());
        if (fresh.permits) setPermits(withChecked(fresh.permits.data.works, fresh.permits.checked));
        else setPermits((p) => p ?? []);
        if (fresh.bluesky) {
          const b = fresh.bluesky.data;
          if (!sources.current.length) setTrustedSources((sources.current = b.trustedSources));
          setReports(b.items);
          if (b.searchFailed) notifyRef.current("Couldn't reach Bluesky search");
        } else {
          // No Worker (local dev) or it's behind: read Bluesky from this browser.
          if (!sources.current.length)
            setTrustedSources((sources.current = await bsky.current.resolveTrustedSources()));
          const { list, searchFailed } = await bsky.current.loadItems(sources.current);
          setReports(list.filter((s) => s.kind !== 'live')); // livestreams are parked
          if (searchFailed) notifyRef.current("Couldn't reach Bluesky search");
        }
      }
      setError(null);
    } catch (e) {
      console.error(e);
      setError("Couldn't load reports. Retrying soon.");
    } finally {
      busy.current = false;
      setLoaded(true);
    }
  }, [demo]);

  // Poll while visible; refresh when the page becomes visible again.
  useEffect(() => {
    void refresh();
    const timer = setInterval(() => {
      if (!document.hidden) void refresh();
    }, config.REFRESH_SECONDS * 1000);
    const onVisible = () => {
      if (!document.hidden) void refresh();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [refresh]);

  // Merge hand-entered works with permits, then place them on the streets. A newer run wins.
  useEffect(() => {
    if (permits === null) return;
    let current = true;
    const manual = demo ? [...manualWorks, ...demoManualWorks()] : manualWorks;
    void placeWorks(mergeWorks(permits, manual)).then((placed) => {
      if (current) setWorks(placed);
    });
    return () => {
      current = false;
    };
  }, [permits, demo]);

  // Geocode reports that only give street names, a few per pass (Nominatim allows one request a second).
  const geocoding = useRef(false);
  useEffect(() => {
    if (geocoding.current) return;
    const todo = reports
      .filter((r) => !r.coords && r.where && reportStatus(r, config.REPORT_HOURS) !== 'expired')
      .slice(0, GEOCODE_PER_PASS);
    if (!todo.length) return;
    geocoding.current = true;
    void (async () => {
      for (const r of todo) {
        const g = await geocode(r.where!);
        if (!g) continue;
        setReports((list) =>
          list.map((x) => (x.id === r.id ? { ...x, coords: g.coords, approx: g.approx } : x)),
        );
      }
      geocoding.current = false;
    })();
  }, [reports]);

  return { reports, works, trustedSources, loaded, error };
}
