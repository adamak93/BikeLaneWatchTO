/* Loads what changes while the page is open, and keeps it fresh:
 *  • City work on the at-risk streets: always (from /api/status).
 *  • Crew reports, trusted sources and removal permits: only when live reports are on
 *    (CONFIG.SHOW_LIVE, or ?demo). Reports come from /api/status; if that's missing or stale (local dev,
 *    or the Worker is behind), the browser reads Bluesky itself.
 * With ?demo, everything is sample data and nothing is fetched.
 */
import { useEffect, useState } from 'react';
import { CONFIG } from '../config.ts';
import { createBlueskyReader } from '../components/bsky/bsky.ts';
import type { Permit, RemovalPermit, Report, TrustedSource } from '../shared/types.ts';
import { currentCityWork } from '../utils/cityWork.ts';
import { demoCityWork, demoPermits, demoReports, demoTrustedSources } from '../utils/demo.ts';
import { fresh, loadStatus, revive } from '../utils/status.ts';

export interface LiveData {
  reports: Report[];
  trustedSources: TrustedSource[];
  /** Removal permits from the City (merged with hand-entered works by useWorks) */
  permits: RemovalPermit[];
  /** Other City work on the at-risk streets */
  cityWork: Permit[];
  /** True once reports have loaded at least once */
  loaded: boolean;
  /** Set when reports couldn't load; cleared by the next successful refresh */
  failed: boolean;
}

const EMPTY: LiveData = {
  reports: [],
  trustedSources: [],
  permits: [],
  cityWork: [],
  loaded: false,
  failed: false,
};
const CITY_WORK_REFRESH_SECONDS = 10 * 60; // when live reports are off, only City work is refreshed

const bluesky = createBlueskyReader(CONFIG);

/** `notify` shows a short message to the visitor (e.g. "Couldn't reach Bluesky search"). */
export function useLiveData({
  live,
  demo,
  notify,
}: {
  live: boolean;
  demo: boolean;
  notify: (msg: string) => void;
}) {
  const [data, setData] = useState<LiveData>(EMPTY);

  useEffect(() => {
    let cancelled = false;
    let loading = false;
    let trusted: TrustedSource[] = [];
    let permitsChanged: string | null = null;

    async function refresh() {
      if (loading) return;
      loading = true;
      try {
        if (demo) {
          if (!cancelled) setData({ reports: demoReports(), trustedSources: demoTrustedSources(), permits: demoPermits(), cityWork: currentCityWork(demoCityWork()), loaded: true, failed: false }); // prettier-ignore
          return;
        }
        const st = await loadStatus();
        const next: Partial<LiveData> = {};
        // City permits: keep what's shown if the Worker is missing or behind.
        if (fresh(st?.permits, 120)) {
          next.cityWork = currentCityWork(st.permits.data.cityWork || []);
          if (live && st.permits.changed !== permitsChanged) {
            permitsChanged = st.permits.changed;
            next.permits = st.permits.data.works;
          }
        }
        if (live) {
          if (fresh(st?.bluesky, 20)) {
            const b = st.bluesky.data;
            next.reports = b.items.map(revive);
            trusted = trusted.length ? trusted : b.trustedSources;
            if (b.searchFailed) notify("Couldn't reach Bluesky search");
          } else {
            // No Worker (local dev) or it's behind: read Bluesky from this browser.
            if (!trusted.length) trusted = await bluesky.resolveTrustedSources();
            const { list, searchFailed } = await bluesky.loadItems(trusted);
            next.reports = list.filter((s) => s.kind !== 'live'); // livestreams: not shown anywhere yet
            if (searchFailed) notify("Couldn't reach Bluesky search");
          }
          next.trustedSources = trusted;
          next.loaded = true;
          next.failed = false;
        }
        if (!cancelled) setData((d) => ({ ...d, ...next }));
      } catch (e) {
        console.error(e);
        if (!cancelled) setData((d) => ({ ...d, failed: true }));
      } finally {
        loading = false;
      }
    }

    refresh();
    const seconds = live ? CONFIG.REFRESH_SECONDS : CITY_WORK_REFRESH_SECONDS;
    const timer = setInterval(() => {
      if (!document.hidden) refresh();
    }, seconds * 1000);
    const onVisible = () => {
      if (!document.hidden) refresh();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      cancelled = true;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [live, demo, notify]);

  return data;
}
