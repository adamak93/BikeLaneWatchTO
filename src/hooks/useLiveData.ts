/* Live data, only while crew reports are on (SHOW_LIVE, or ?demo): crew reports from Bluesky and City removal
 * permits, refreshed on a timer. Both normally come from the Worker's /api/status, so phones don't each poll
 * Bluesky. If the Worker's reports are missing or stale (it's down, or local dev), this browser reads Bluesky
 * itself. Reports without coordinates are geocoded from their "Where:" line. Ported from site/js/live.js.
 */
import { useEffect, useRef, useState } from 'react'
import { CONFIG } from '../constants/config'
import { DEMO } from '../constants/mode'
import { createReader } from '../lib/bluesky/reader'
import { demoPermits, demoReports, demoTrustedSources } from '../services/demo'
import { geocode } from '../services/geocode'
import { fresh, loadStatus } from '../services/status'
import type { Report, TrustedSource } from '../types/report'
import type { RawReport } from '../types/status'
import type { RawWork } from '../types/works'
import { isVisible } from '../utils/reports'
import { usePolling } from './usePolling'
import { useToast } from './useToast'

const revive = (r: RawReport): Report => ({ ...r, created: new Date(r.created), when: new Date(r.when) })
const bluesky = createReader(CONFIG)
/** Livestream posts: the feature is parked on the feature/live-tab branch, so they're left out. */
const notLive = (r: Report) => r.kind !== 'live'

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

  usePolling(async () => {
    try {
      if (DEMO) {
        setReports(demoReports())
        setPermits((p) => p ?? demoPermits())
        setTrustedSources(demoTrustedSources())
      } else {
        const st = await loadStatus()
        const p = st?.permits
        if (fresh(p, 120) && p.changed !== permitsChanged.current) {
          permitsChanged.current = p.changed
          setPermits(p.data.works)
        }
        const b = st?.bluesky
        if (fresh(b, 20)) {
          setReports(b.data.items.map(revive).filter(notLive))
          setTrustedSources((t) => (t.length ? t : b.data.trustedSources))
          if (b.data.searchFailed) toast("Couldn't reach Bluesky search")
        } else { // no Worker (local dev), or it's behind: read Bluesky from this browser
          let sources = trustedSources
          if (!sources.length) {
            sources = await bluesky.resolveTrustedSources()
            setTrustedSources(sources)
          }
          const { reports: list, searchFailed } = await bluesky.loadReports(sources)
          setReports(list.filter(notLive))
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
