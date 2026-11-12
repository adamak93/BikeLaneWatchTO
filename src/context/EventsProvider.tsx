/* Loads the events once and gives every page the ones still to come (useEvents). Each event drops off by
 * itself at its end time, even if the page stays open. Also marks <body> with .has-event while there's
 * one, which shows the .event-only parts (base.css).
 */
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { loadEvents } from '../services/events'
import type { UpcomingEvent } from '../types/event'
import { EventsContext } from './eventsContext'

const MAX_TIMEOUT = 2 ** 31 - 1

export function EventsProvider({ children }: { children: ReactNode }) {
  const [all, setAll] = useState<UpcomingEvent[]>([])
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    let live = true
    loadEvents().then((list) => {
      if (!live) return
      setNow(Date.now())
      setAll(list)
    })
    return () => { live = false }
  }, [])

  const upcoming = useMemo(() => all.filter((e) => e.ends.getTime() > now), [all, now])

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
