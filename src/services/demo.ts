/* Sample data for ?demo, shaped like the real thing. The page shows a "SAMPLE DATA" banner. */
import type { AccountEvent } from '../lib/bluesky/events'
import type { Report, TrustedSource } from '../types/report'
import type { CityWork, RawWork } from '../types/works'

const DAY = 864e5
const CITY_MAP = 'https://www.toronto.ca/services-payments/streets-parking-transportation/road-restrictions-closures/restrictions-map/'

export function demoReports(): Report[] {
  const now = Date.now()
  const mod = ['demo-source.bsky.social']
  const make = (o: Partial<Report> & Pick<Report, 'id' | 'when'>): Report => ({
    kind: 'sighting', url: 'https://bsky.app', text: '', author: { did: '', handle: 'demo.bsky.social' },
    created: o.when, where: null, heading: null, what: null, coords: null, approx: false,
    media: { images: [], videos: [], links: [] }, verified: false, verifiedBy: [], notes: [], cleared: false,
    ...o,
  })
  return [
    make({
      id: 'demo-1', where: 'Bloor St W & Islington Ave', what: 'Crew removing lane', heading: 'East toward Kipling',
      when: new Date(now - 35 * 60e3), coords: [43.6448, -79.5232], verified: true, verifiedBy: mod,
      notes: [{ by: mod[0], text: 'Confirmed with three photos. Two trucks and a skid steer.' }],
    }),
    make({ id: 'demo-2', where: 'Bloor St W & Spadina Ave', what: 'Posted notice of upcoming work', when: new Date(now + 20 * 3600e3), coords: [43.66651, -79.40384], verified: true, verifiedBy: mod }),
    make({ id: 'demo-3', where: 'University Ave & Dundas St W', what: 'Crew/equipment staging', when: new Date(now - 10 * 60e3), coords: [43.655, -79.3887] }),
  ]
}

/** Shapes match what worker/permits.js produces. */
export function demoPermits(): RawWork[] {
  const now = Date.now()
  const base = { contractor: 'Demo Contracting Ltd.', source: CITY_MAP, latlngs: [] }
  return [
    { ...base, id: 'permit-demo-1', permit: 'DEMO-1', street: 'Bloor St W', from: 'Royal York Rd', to: 'Clissold Rd', title: 'Bloor St W: Royal York Rd to Clissold Rd', details: 'Removal of asphalt and line marking. New asphalt and line configuration works.', start: new Date(now - 2 * DAY).toISOString(), end: new Date(now + 34 * DAY).toISOString(), status: 'active' },
    { ...base, id: 'permit-demo-2', permit: 'DEMO-2', street: 'Bloor St W', from: 'Islington Ave', to: 'Kipling Ave', title: 'Bloor St W: Islington Ave to Kipling Ave', details: 'Removal of line marking. New line configuration works.', start: new Date(now + 5 * DAY).toISOString(), end: new Date(now + 30 * DAY).toISOString(), status: 'planned' },
    { ...base, id: 'permit-demo-3', permit: 'DEMO-3', street: 'Bloor St W', from: 'Jane St', to: 'Runnymede Rd', title: 'Bloor St W: Jane St to Runnymede Rd', details: 'Line marking and lane configuration works.', start: new Date(now - 40 * DAY).toISOString(), end: new Date(now - 3 * DAY).toISOString(), status: 'ended' },
  ]
}

/** Shapes match `cityWork` from worker/permits.js. */
export function demoCityWork(): CityWork[] {
  const now = Date.now()
  return [
    { id: 'permit-demo-city-1', title: 'University Ave: Armoury St to Dundas St W', details: 'Installation of approximately 830 m of 300 mm watermain.', contractor: 'Demo Utilities Inc.', source: CITY_MAP, start: new Date(now - 30 * DAY).toISOString(), end: new Date(now + 200 * DAY).toISOString(), latlngs: [[43.65155, -79.3868], [43.6552, -79.3886]] },
    { id: 'permit-demo-city-2', title: 'Avenue Rd: at Davenport Rd', details: 'Permanent Surface Reinstatement to Toronto water repairs.', contractor: null, source: CITY_MAP, start: new Date(now + 3 * DAY).toISOString(), end: new Date(now + 10 * DAY).toISOString(), latlngs: [[43.67489, -79.39665], [43.67515, -79.39676]] },
  ]
}

export const demoTrustedSources = (): TrustedSource[] => [{ handle: 'demo-source.bsky.social' }]

/** Shapes match src/lib/bluesky/events.ts: an event the site's account made on atmo.rsvp. */
export function demoAccountEvents(): AccountEvent[] {
  const start = new Date(Date.now() + 3 * DAY)
  start.setUTCHours(23, 0, 0, 0) // 6 PM Toronto time
  return [{
    rkey: 'demo-rsvp',
    name: 'Bike repair night (sample atmo.rsvp event)',
    starts: start.toISOString(),
    ends: new Date(start.getTime() + 2 * 3600e3).toISOString(),
    place: '401 Richmond Street West, Toronto',
    address: '401 Richmond Street West, Toronto',
    coords: [43.6486, -79.3951],
    description: [[{ text: 'Hosted by ' }, { text: '@demo.bsky.social', href: 'https://bsky.app/profile/demo.bsky.social' }], [{ text: 'Bring your bike and we will help you tune it up for winter.' }]],
    url: 'https://atmo.rsvp',
  }]
}
