/* City road restrictions → removal work (worker/permits.js). */
import { describe, expect, it } from 'vitest'
import * as Permits from '../worker/permits.js'

type Rec = Record<string, unknown>
const rec = (o: Rec): Rec => ({
  id: 'Tor-X', road: 'Bloor St W', name: '', district: 'ETOBICOKE YORK', latitude: '43.6470', longitude: '-79.5120', planned: 1,
  startTime: String(Date.parse('2026-10-13T04:01:00Z')), endTime: String(Date.parse('2026-11-18T04:59:00Z')), expired: 0,
  contractor: 'Verdi Alliance Civil', description: '', specialEvent: 'No', fromRoad: 'Royal York Rd', toRoad: 'Clissold Rd',
  maxImpact: 'High', geoPolyline: '[-79.510820,43.647480],[-79.511360,43.647360],[-79.511360,43.647360],[-79.512480,43.647120]', ...o,
})
// Same layout as the live feed, including the invalid "\ " escape it has carried.
const feed = (records: Rec[]) => `{"Closure": [${records.map((r) => JSON.stringify(r)).join(',\n')}                ]}`.replace('Water - Sewer', 'Water \\ Sewer')
const records = [
  rec({ id: 'Tor-RD032026-228', description: 'Toronto-TMC: Removal of asphalt and line marking. New asphalt and line configuration works.' }),
  rec({ id: 'Tor-WATER', road: 'Queen St W', description: 'Toronto-TMC: Water - Sewer' }),
  rec({ id: 'Tor-RUN', description: 'Road is temporarily closed due to the Toronto Waterfront Marathon', specialEvent: 'Yes' }),
  rec({ id: 'Tor-UNIV', road: 'University Ave', fromRoad: 'Armoury St', toRoad: 'Dundas St W', description: 'Installation of watermain' }),
  rec({ id: 'Tor-YONGE-N', road: 'Yonge St', latitude: '43.7600', description: 'Bike lane removal' }),
  rec({ id: 'Tor-SMALL', description: 'Sidewalk repair', maxImpact: 'Low' }),
]
const ids = (list: { permit: string }[]) => list.map((x) => x.permit).join()

describe('City permits', () => {
  it('finds the bike lane removal and ignores everything else', () => {
    const now = Date.parse('2026-10-15T12:00:00Z')
    const r = Permits.update(feed(records), {}, now)
    expect(ids(r.works)).toBe('Tor-RD032026-228')
    const w = r.works[0]
    expect(w.status).toBe('active')
    expect(w.title).toBe('Bloor St W: Royal York Rd to Clissold Rd')
    expect(w.details, 'the Toronto-TMC: prefix should be gone').toMatch(/^Removal of asphalt/)
    expect(w.latlngs).toHaveLength(3)
    expect(w.latlngs[0]).toEqual([43.64748, -79.51082])
    expect(ids(r.review), 'only the University Ave watermain').toBe('Tor-UNIV')
    expect(ids(r.cityWork), 'the sidewalk repair and the watermain; not the removal, the marathon or other streets').toBe('Tor-SMALL,Tor-UNIV')
    expect(Permits.update(feed(records), {}, Date.parse('2026-11-19T00:00:00Z')).cityWork, 'City work past its end date drops off').toHaveLength(0)
    expect(JSON.stringify(Permits.update(feed([...records].reverse()), {}, now).cityWork), 'order must not depend on the feed (or the Worker rewrites KV every run)')
      .toBe(JSON.stringify(r.cityWork))
  })

  it('goes scheduled → active → "permit ended" after the City drops it', () => {
    const day = 864e5
    const start = Date.parse('2026-10-13T04:01:00Z')
    const first = Permits.update(feed(records), {}, start - 2 * day)
    expect(first.works[0].status).toBe('planned')
    const gone = Permits.update(feed(records.slice(1)), first.seen, start + 10 * day)
    expect(gone.works.map((w: { status: string }) => w.status)).toEqual(['ended'])
    const later = Permits.update(feed(records.slice(1)), gone.seen, Date.parse('2026-11-18T05:00:00Z') + 61 * day)
    expect(later.works, 'ended permits drop off after 60 days').toHaveLength(0)
  })

  it('scans a feed the size of the real one (~4 MB) cheaply', () => {
    const filler = Array.from({ length: 3000 }, (_, i) => rec({ id: `Tor-F${i}`, road: 'Queen St E', description: 'x'.repeat(900) }))
    const big = feed([...filler.slice(0, 1500), records[0], ...filler.slice(1500)])
    expect(big.length).toBeGreaterThan(3e6)
    const t = performance.now()
    const r = Permits.update(big, {})
    const ms = performance.now() - t
    expect(r.works).toHaveLength(1)
    expect(ms, 'the Workers Free plan allows 10 ms of CPU per timer run').toBeLessThan(25)
  })
})
