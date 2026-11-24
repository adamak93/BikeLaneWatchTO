import { createContext } from 'react'
import type { UpcomingEvent } from '../types/event'

/** Events that haven't ended yet, soonest first. Provided by <EventsProvider>. */
export const EventsContext = createContext<UpcomingEvent[]>([])
