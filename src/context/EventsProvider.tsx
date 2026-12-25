/* Gives every page the events still to come (useEvents): the files in src/content/events/ (loaded once) and the
 * site account's atmo.rsvp events (checked every few minutes, so a new one shows without a reload). Each event
 * drops off by itself at its end time, even if the page stays open. Also marks <body> with .has-event while
 * there's one, which shows the .event-only parts (base.css).
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { usePolling } from '../hooks/usePolling'
import { fetchAccountEvents, placeEvents } from '../services/accountEvents'
import { loadEvents } from '../services/events'
import type { UpcomingEvent } from '../types/event'
import { toUpcoming } from '../utils/accountEvent'
import { EventsContext } from './eventsContext'

const MAX_TIMEOUT = 2 ** 31 - 1
/** How often to check the account for new or changed atmo.rsvp events. */
const ACCOUNT_REFRESH_MS = 5 * 60e3

export function EventsProvider({ children }: { children: ReactNode }) {
  const [files, setFiles] = useState<UpcomingEvent[]>([])
  const [account, setAccount] = useState<UpcomingEvent[]>([])
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    let live = true
    loadEvents().then((list) => {
      if (!live) return
      setNow(Date.now())
      setFiles(list)
    })
    return () => { live = false }
  }, [])

  // Only replace the list when the events changed, so the map doesn't redraw its pins on every check.
  const accountKey = useRef('')
  usePolling(async () => {
    try {
      const items = await fetchAccountEvents()
      const key = JSON.stringify(items)
      if (key === accountKey.current) return
      const list = await placeEvents(items.map(toUpcoming))
      accountKey.current = key
      setNow(Date.now())
      setAccount(list)
    } catch (e) {
      console.warn("Couldn't read the account's atmo.rsvp events", e) // keep showing the last ones
    }
  }, ACCOUNT_REFRESH_MS)

  const upcoming = useMemo(
    () => [...files, ...account]
      .filter((e) => e.ends.getTime() > now)
      .sort((a, b) => a.starts.getTime() - b.starts.getTime() || a.ends.getTime() - b.ends.getTime()),
    [files, account, now],
  )

  // Check again a second after the next one ends.
  useEffect(() => {
    if (!upcoming.length) return
    const next = Math.min(...upcoming.map((e) => e.ends.getTime())) - Date.now()
    const t = setTimeout(() => setNow(Date.now()), Math.min(Math.max(next, 0) + 1000, MAX_TIMEOUT))
    return () => clearTimeout(t)
  }, [upcoming])

  const hasEvent = upcoming.length > 0
  useEffect(() => {
    document.body.classList.toggle('has-event', hasEvent)
  }, [hasEvent])

  return <EventsContext value={upcoming}>{children}</EventsContext>
}
