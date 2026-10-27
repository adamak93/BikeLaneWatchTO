// Sample data for ?demo: every status a report or stretch of work can have, without touching Bluesky
// or the Worker. Same types as real data, so it can't drift from what the Worker sends.
import { CITY_MAP_URL } from '../../shared/sources.ts';
import type { Report, Source, TrustedSource, Work } from '../../shared/types.ts';

export const DEMO_SOURCE: TrustedSource = { handle: 'demo-source.bsky.social' };

export function demoReports(now = Date.now()): Report[] {
  const ago = (min: number) => new Date(now - min * 60e3).toISOString();
  const base = (id: string, when: string): Report => ({
    id,
    kind: 'sighting',
    stream: null,
    url: 'https://bsky.app',
    text: '',
    author: { did: 'did:plc:demo', handle: 'demo.bsky.social' },
    created: when,
    when,
    where: null,
    heading: null,
    what: null,
    coords: null,
    approx: false,
    media: { images: [], videos: [], links: [] },
    verifiedBy: [],
    notes: [],
    cleared: false,
    sources: [
      { kind: 'community', label: '@demo.bsky.social', url: 'https://bsky.app', asOf: when },
    ],
  });
  const confirmed = (r: Report): Report => ({
    ...r,
    verifiedBy: [DEMO_SOURCE.handle],
    sources: [
      { kind: 'trusted-bluesky', label: `@${DEMO_SOURCE.handle}`, url: r.url, asOf: r.created },
    ],
  });
  return [
    confirmed({
      ...base('demo-1', ago(35)),
      where: 'Bloor St W & Islington Ave',
      what: 'Crew removing lane',
      heading: 'East toward Kipling',
      coords: [43.6448, -79.5232],
      notes: [
        {
          by: DEMO_SOURCE.handle,
          text: 'Confirmed with three photos. Two trucks and a skid steer.',
        },
      ],
    }),
    confirmed({
      ...base('demo-2', ago(-20 * 60)),
      where: 'Bloor St W & Spadina Ave',
      what: 'Posted notice of upcoming work',
      coords: [43.66651, -79.40384],
    }),
    {
      ...base('demo-3', ago(10)),
      where: 'University Ave & Dundas St W',
      what: 'Crew/equipment staging',
      coords: [43.655, -79.3887],
    },
    {
      ...confirmed({
        ...base('demo-4', ago(150)),
        where: 'Avenue Rd & Davenport Rd',
        what: 'Crew removing lane',
      }),
      coords: [43.6747, -79.3966],
      cleared: true,
    },
  ];
}

/** Shaped like the Worker's permit works (src/worker/permits.ts). */
export function demoPermits(now = Date.now()): Work[] {
  const day = 864e5;
  const iso = (d: number) => new Date(now + d * day).toISOString();
  const permit = (
    id: string,
    from: string,
    to: string,
    details: string,
    start: number,
    end: number,
    extra: Partial<Source> = {},
  ): Work => ({
    id: `permit-${id}`,
    street: 'Bloor St W',
    from,
    to,
    title: `Bloor St W: ${from} to ${to}`,
    details,
    latlngs: [],
    sources: [
      {
        kind: 'city-permit',
        label: `City permit ${id}`,
        url: CITY_MAP_URL,
        asOf: iso(start),
        start: iso(start),
        end: iso(end),
        ...extra,
      },
    ],
    permit: { id, contractor: 'Demo Contracting Ltd.', impact: 'High' },
  });
  return [
    permit(
      'DEMO-1',
      'Royal York Rd',
      'Clissold Rd',
      'Removal of asphalt and line marking. New asphalt and line configuration works.',
      -2,
      34,
    ),
    permit(
      'DEMO-2',
      'Islington Ave',
      'Kipling Ave',
      'Removal of line marking. New line configuration works.',
      5,
      30,
    ),
    permit(
      'DEMO-3',
      'Jane St',
      'Runnymede Rd',
      'Line marking and lane configuration works.',
      -40,
      -3,
    ),
  ];
}

/** A stretch the organizers confirmed, to show that status in demo mode. */
export function demoManualWorks(now = Date.now()): Work[] {
  const today = new Date(now - 864e5).toISOString().slice(0, 10);
  return [
    {
      id: 'works-demo-organizers',
      street: 'Bloor St W',
      from: 'Dufferin St',
      to: 'Lansdowne Ave',
      title: 'Bloor St W: Dufferin St to Lansdowne Ave',
      details: 'Organizers on site report crews removing bollards.',
      latlngs: [],
      sources: [
        {
          kind: 'organizers',
          label: 'Organizers (demo)',
          url: 'https://example.com',
          asOf: today,
          start: today,
          end: null,
        },
      ],
    },
  ];
}
