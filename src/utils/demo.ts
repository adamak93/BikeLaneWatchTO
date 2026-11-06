/* Sample data for ?demo, shaped like the real thing. The page shows a "SAMPLE DATA" banner (src/app/DemoBanner.tsx). */
import type { Permit, RemovalPermit, Report, TrustedSource } from '../shared/types.ts';
import { CITY_MAP_URL } from './cityWork.ts';

const DAY = 864e5;

export function demoReports(now = Date.now()): Report[] {
  const source = 'demo-source.bsky.social';
  const base: Omit<Report, 'id' | 'where' | 'what' | 'when' | 'coords'> = {
    kind: 'sighting',
    stream: null,
    url: 'https://bsky.app',
    text: '',
    author: { handle: 'demo.bsky.social' },
    created: new Date(now - 20 * 60e3),
    heading: null,
    approx: false,
    media: { images: [], videos: [], links: [] },
    verified: false,
    verifiedBy: [],
    notes: [],
    cleared: false,
  };
  return [
    {
      ...base,
      id: 'demo-1',
      where: 'Bloor St W & Islington Ave',
      what: 'Crew removing lane',
      heading: 'East toward Kipling',
      when: new Date(now - 35 * 60e3),
      coords: [43.6448, -79.5232],
      verified: true,
      verifiedBy: [source],
      notes: [{ by: source, text: 'Confirmed with three photos. Two trucks and a skid steer.' }],
    },
    {
      ...base,
      id: 'demo-2',
      where: 'Bloor St W & Spadina Ave',
      what: 'Posted notice of upcoming work',
      when: new Date(now + 20 * 3600e3),
      coords: [43.66651, -79.40384],
      verified: true,
      verifiedBy: [source],
    },
    {
      ...base,
      id: 'demo-3',
      where: 'University Ave & Dundas St W',
      what: 'Crew/equipment staging',
      when: new Date(now - 10 * 60e3),
      coords: [43.655, -79.3887],
    },
  ];
}

/** Shapes match what src/worker/permits.ts produces. */
export function demoPermits(now = Date.now()): RemovalPermit[] {
  const base = {
    contractor: 'Demo Contracting Ltd.',
    impact: 'High',
    source: CITY_MAP_URL,
    latlngs: [],
  };
  const iso = (offsetDays: number) => new Date(now + offsetDays * DAY).toISOString();
  return [
    { ...base, id: 'permit-demo-1', permit: 'DEMO-1', street: 'Bloor St W', from: 'Royal York Rd', to: 'Clissold Rd', title: 'Bloor St W: Royal York Rd to Clissold Rd', details: 'Removal of asphalt and line marking. New asphalt and line configuration works.', start: iso(-2), end: iso(34), status: 'active' },
    { ...base, id: 'permit-demo-2', permit: 'DEMO-2', street: 'Bloor St W', from: 'Islington Ave', to: 'Kipling Ave', title: 'Bloor St W: Islington Ave to Kipling Ave', details: 'Removal of line marking. New line configuration works.', start: iso(5), end: iso(30), status: 'planned' },
    { ...base, id: 'permit-demo-3', permit: 'DEMO-3', street: 'Bloor St W', from: 'Jane St', to: 'Runnymede Rd', title: 'Bloor St W: Jane St to Runnymede Rd', details: 'Line marking and lane configuration works.', start: iso(-40), end: iso(-3), status: 'ended' },
  ]; // prettier-ignore
}

/** Shapes match `cityWork` from src/worker/permits.ts. */
export function demoCityWork(now = Date.now()): Permit[] {
  const iso = (offsetDays: number) => new Date(now + offsetDays * DAY).toISOString();
  return [
    { id: 'permit-demo-city-1', permit: 'DEMO-C1', street: 'University Ave', from: 'Armoury St', to: 'Dundas St W', title: 'University Ave: Armoury St to Dundas St W', details: 'Installation of approximately 830 m of 300 mm watermain.', contractor: 'Demo Utilities Inc.', impact: 'High', start: iso(-30), end: iso(200), latlngs: [[43.65155, -79.3868], [43.6552, -79.3886]], source: CITY_MAP_URL },
    { id: 'permit-demo-city-2', permit: 'DEMO-C2', street: 'Avenue Rd', from: 'Davenport Rd', to: 'Davenport Rd', title: 'Avenue Rd: at Davenport Rd', details: 'Permanent Surface Reinstatement to Toronto water repairs.', contractor: null, impact: 'Medium', start: iso(3), end: iso(10), latlngs: [[43.67489, -79.39665], [43.67515, -79.39676]], source: CITY_MAP_URL },
  ]; // prettier-ignore
}

export const demoTrustedSources = (): TrustedSource[] => [{ handle: 'demo-source.bsky.social' }];
