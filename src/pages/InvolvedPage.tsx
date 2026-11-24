/* Get involved: the landing page, at /. */
import { useRef } from 'react'
import { Content } from '../components/content/Content'
import { EventDetails } from '../components/content/EventDetails'
import { useEvents } from '../hooks/useEvents'
import { useScrollToHash } from '../hooks/useScrollToHash'

export function InvolvedPage() {
  const events = useEvents()
  const eventsRef = useRef<HTMLElement>(null)
  useScrollToHash(eventsRef, events.length > 0) // /#town-hall, before the events have loaded

  return (
    <section className="panel scroll" id="panel-involved" role="tabpanel" aria-labelledby="tab-involved">
      <div className="wrap involved-wrap">
        <Content className="photo-wrap" file="involved/01-photo.photo.md" eager />
        <Content className="hero" file="involved/02-hero.hero.md" />

        {/* Upcoming events, each until it ends. The whole block goes when there are none. */}
        {events.length > 0 && (
          <section className="events-block" ref={eventsRef}>
            <h2 id="events">Upcoming events</h2>
            <div id="events-list">
              {events.map((ev) => (
                <div className="event" key={ev.id}><EventDetails event={ev} /></div>
              ))}
            </div>
          </section>
        )}

        <div className="involved-main">
          <Content file="involved/03-volunteer.section.md" />
          <Content file="involved/04-donate.section.md" />
          <Content file="involved/05-stay-updated.section.md" />
        </div>
        <aside className="involved-side">
          <Content file="involved/06-key-dates.timeline.md" />
          <Content file="involved/07-closed-lane.boxed.md" />
        </aside>
      </div>
    </section>
  )
}
