/* Live data, only while crew reports are on (SHOW_LIVE, or ?demo): crew reports from Bluesky and City removal
 * permits, refreshed on a timer. Both normally come from the Worker's /api/status, so phones don't each poll
 * Bluesky. If the Worker's reports are missing or stale (it's down, or local dev), this browser reads Bluesky
 * itself. Reports without coordinates are geocoded from their "Where:" line.
 */
import { useEffect, useRef, useState } from 'react'
import { CONFIG } from '../constants/config'
import { DEMO } from '../constants/mode'
import { createReader } from '../lib/bluesky/reader'
import { demoPermits, demoReports, demoTrustedSources } from '../services/demo'
import { geocode } from '../services/geocode'
import { BLUESKY_STALE_MIN, fresh, loadStatus, PERMITS_STALE_MIN } from '../services/status'
import type { Report, TrustedSource } from '../types/report'
import type { RawReport } from '../types/status'
import type { RawWork } from '../types/works'
import { isVisible, statusOf } from '../utils/reports'
import { usePolling } from './usePolling'
import { useToast } from './useToast'

const revive = (r: RawReport): Report => ({ ...r, created: new Date(r.created), when: new Date(r.when) })
const bluesky = createReader(CONFIG)
/** Livestream posts: the feature is parked on the feature/live-tab branch, so they're left out. */
const notLive = (r: Report) => r.kind !== 'live'
/** Every report's status right now (they move from upcoming to active to expired as time passes). */
const statusKey = (list: Report[]) => list.map((r) => `${r.id}:${statusOf(r, CONFIG.EXPIRE_HOURS)}`).join()
/** New data loses the coordinates found from "Where:" lines; copy them over from the list being replaced. */
function keepGeocoded(next: Report[], prev: Report[]): Report[] {
  const found = new Map(prev.filter((r) => r.coords).map((r) => [r.id, r]))
  return next.map((r) => {
    const old = !r.coords && r.where === found.get(r.id)?.where ? found.get(r.id) : undefined
    return old ? { ...r, coords: old.coords, approx: old.approx } : r
  })
}

export interface LiveData {
  reports: Report[]
  /** City removal permits, or null until they've loaded (hand-entered work shows meanwhile). */
  permits: RawWork[] | null
  trustedSources: TrustedSource[]
  /** Reports have loaded at least once. */
  loaded: boolean
  /** The last refresh failed. */
  failed: boolean
}

export function useLiveData(enabled: boolean, showPending: boolean): LiveData {
  const [reports, setReports] = useState<Report[]>([])
  const [permits, setPermits] = useState<RawWork[] | null>(null)
  const [trustedSources, setTrustedSources] = useState<TrustedSource[]>([])
  const [loaded, setLoaded] = useState(false)
  const [failed, setFailed] = useState(false)
  const permitsChanged = useRef<string | undefined>(undefined)
  const toast = useToast()

  // The map redraws its markers whenever `reports` is a new array, so only make one when the data changed or a
  // report's status moved, not on every poll.
  const reportsRef = useRef(reports)
  useEffect(() => { reportsRef.current = reports }, [reports])
  const dataKey = useRef<string | undefined>(undefined)
  const shownKey = useRef('')
  /** `key` identifies the data (the Worker's `changed` time, or the list itself); `load` is only called when it's new. */
  const applyReports = (key: string, load: () => Report[]) => {
    const prev = reportsRef.current
    let next = prev
    if (key !== dataKey.current) {
      dataKey.current = key
      next = keepGeocoded(load(), prev)
    }
    const shown = statusKey(next)
    if (next === prev && shown === shownKey.current) return
    shownKey.current = shown
    reportsRef.current = next === prev ? [...prev] : next
    setReports(reportsRef.current)
  }

  usePolling(async () => {
    try {
      if (DEMO) {
        setReports(demoReports())
        setPermits((p) => p ?? demoPermits())
        setTrustedSources(demoTrustedSources())
      } else {
        const st = await loadStatus()
        const p = st?.permits
        if (fresh(p, PERMITS_STALE_MIN) && p.changed !== permitsChanged.current) {
          permitsChanged.current = p.changed
          setPermits(p.data.works)
        }
        const b = st?.bluesky
        if (fresh(b, BLUESKY_STALE_MIN)) {
          applyReports(`worker:${b.changed}`, () => b.data.items.map(revive).filter(notLive))
          setTrustedSources((t) => (t.length ? t : b.data.trustedSources))
          if (b.data.searchFailed) toast("Couldn't reach Bluesky search")
        } else { // no Worker (local dev), or it's behind: read Bluesky from this browser
          let sources = trustedSources
          if (!sources.length) {
            sources = await bluesky.resolveTrustedSources()
            setTrustedSources(sources)
          }
          const { reports: list, searchFailed } = await bluesky.loadReports(sources)
          const own = list.filter(notLive)
          applyReports(`browser:${JSON.stringify(own)}`, () => own)
          if (searchFailed) toast("Couldn't reach Bluesky search")
        }
      }
      setLoaded(true)
      setFailed(false)
    } catch (e) {
      console.error(e)
      setFailed(true)
    }
  }, CONFIG.REFRESH_SECONDS * 1000, enabled)

  // Reports that only say where in words: find them on the map, a few at a time. Each one found updates the
  // list, which runs this again for the rest (results are cached, so repeats are instant).
  useEffect(() => {
    const todo = reports
      .filter((r) => !r.coords && r.where && isVisible(r, CONFIG.EXPIRE_HOURS, showPending))
      .slice(0, 15)
    if (!todo.length) return
    let cancelled = false
    ;(async () => {
      for (const r of todo) {
        const g = await geocode(r.where!)
        if (cancelled) return
        if (g) setReports((list) => list.map((x) => (x.id === r.id ? { ...x, coords: g.coords, approx: g.approx } : x)))
      }
    })()
    return () => { cancelled = true }
  }, [reports, showPending])

  return { reports, permits, trustedSources, loaded, failed }
}
