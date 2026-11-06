/* What every part of the page can read and do, provided by <App>. Components get it with useApp().
 * Data flows one way: App loads it (src/app/use*.ts), components show it, and user actions call the
 * functions here, which update App's state.
 */
import { createContext, useContext } from 'react';
import type { Location } from './useRouter.ts';
import type { CurrentEvent } from './useEvents.ts';
import type { Work } from '../utils/works.ts';
import type { MapController } from '../components/map/controller.ts';
import type { Permit, Report, TrustedSource } from '../shared/types.ts';

export interface AppValue {
  /** Crew reports and removal work are on (CONFIG.SHOW_LIVE, or ?demo) */
  live: boolean;
  /** ?demo: sample data, with a banner saying so */
  demo: boolean;

  loc: Location;
  navigate: (to: string, opts?: { replace?: boolean }) => void;

  /** Every loaded crew report, with places found where possible. Filter with isVisible() */
  reports: Report[];
  trustedSources: TrustedSource[];
  works: Work[];
  cityWork: Permit[];
  /** Events that haven't ended, soonest first */
  events: CurrentEvent[];
  /** Reports have loaded at least once */
  reportsLoaded: boolean;
  /** The last attempt to load reports failed */
  reportsFailed: boolean;

  /** The visitor's choice: show unverified reports too (remembered in this browser) */
  showPending: boolean;
  setShowPending: (on: boolean) => void;

  /** The card highlighted in the list */
  selectedId: string | null;
  /** Highlights a card in the list and scrolls it into view */
  select: (id: string) => void;
  /** Closes the sheet (phones) and moves the map to it */
  showOnMap: (id: string) => void;

  /** Phones: the list pulled up over the map */
  sheetOpen: boolean;
  setSheetOpen: (open: boolean) => void;

  map: MapController | null;
  setMap: (map: MapController | null) => void;

  openReport: () => void;
  /** A short message at the bottom of the screen */
  notify: (msg: string) => void;
}

export const AppContext = createContext<AppValue | null>(null);

export function useApp() {
  const v = useContext(AppContext);
  if (!v) throw new Error('useApp() must be used inside <App>');
  return v;
}
