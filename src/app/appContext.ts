// The shared app state's shape and the hook features use to read it. The provider is in AppState.tsx.
import { createContext, useContext } from 'react';
import type { ReportStatus, WorkStatus } from '../shared/sources.ts';
import type { LatLng, Report, TrustedSource, Work } from '../shared/types.ts';

/** Where a selection came from, so the map and the list each react only to the other. */
export interface Focus {
  id: string;
  from: 'map' | 'list' | 'link';
  /** Increments on every selection, so selecting the same item twice still reacts. */
  n: number;
}

export interface ReportItem {
  report: Report;
  status: Exclude<ReportStatus, 'expired'>;
}

export interface WorkItem {
  work: Work;
  status: WorkStatus;
}

export interface AppState {
  demo: boolean;
  /** The time statuses were worked out at. Ticks every minute. */
  now: number;
  /** Current reports (expired ones removed) and works, each with its status. */
  reports: ReportItem[];
  works: WorkItem[];
  trustedSources: TrustedSource[];
  loaded: boolean;
  error: string | null;
  focus: Focus | null;
  select: (id: string, from: Focus['from']) => void;
  hoverId: string | null;
  setHover: (id: string | null) => void;
  toast: { text: string; n: number } | null;
  notify: (text: string) => void;
  /** When the report form was opened (ms), or null while it's closed. */
  reportOpenedAt: number | null;
  setReportOpen: (open: boolean) => void;
  /** The main map's current view, for opening the report form's pin map in the same place. */
  mapView: React.RefObject<(() => { center: LatLng; zoom: number }) | null>;
}

export const AppContext = createContext<AppState | null>(null);

export function useApp(): AppState {
  const v = useContext(AppContext);
  if (!v) throw new Error('useApp() must be used inside <AppProvider>');
  return v;
}
