/* Get involved: the landing page, at /. Same structure as #panel-involved in legacy/site/index.html. */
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
        <Content className="photo-wrap" file="involved/photo.md" layout="photo" eager />
        <Content className="hero" file="involved/hero.md" layout="hero" />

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
          <Content file="involved/volunteer.md" />
          <Content file="involved/donate.md" />
          <Content file="involved/stay-updated.md" />
        </div>
        <aside className="involved-side">
          <Content file="involved/key-dates.md" />
          <Content file="involved/closed-lane.md" layout="boxed" />
        </aside>
      </div>
    </section>
  )
}
