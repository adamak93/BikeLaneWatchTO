import { useContext } from 'react'
import { EventsContext } from '../context/eventsContext'

/** Events from src/content/events/ that haven't ended yet, soonest first. Updates as each one ends. */
export const useEvents = () => useContext(EventsContext)
