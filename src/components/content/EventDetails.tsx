/* An upcoming event in full, for "Upcoming events" on the landing page. Ported from the 'event' layout of
 * render() in legacy/site/js/content/markdown.js. The settings come from the parsed event; the text from
 * its file. On wide screens, everything from the first ### (the "Bring" list) goes on the right.
 */
import type { UpcomingEvent } from '../../types/event'
import { fmtClock, fmtEventDay } from '../../utils/time'
import { SiteLink } from '../layout/SiteLink'
import { Blocks } from './Blocks'
import { ContentLink } from './Inlines'

export function EventDetails({ event: ev }: { event: UpcomingEvent }) {
  const s = ev.content
  const when = ev.ride ? `Meet ${fmtClock(ev.starts)} · ride ${fmtClock(ev.ride)}` : `Starts ${fmtClock(ev.starts)}`
  const split = s.blocks.findIndex((b) => b.t === 'heading')
  const [main, side] = split < 0 ? [s.blocks, []] : [s.blocks.slice(0, split), s.blocks.slice(split)]
  return (
    <>
      <div className="event-main">
        <p className="eyebrow"><span className="pill pill-event">{ev.kind}</span> {fmtEventDay(ev.starts)}</p>
        <h3 className="event-title" id={s.id || undefined}>{s.title}</h3>
        <p className="event-when"><strong>{when}</strong><br />{ev.place}</p>
        <div className="cta">
          <SiteLink className="btn btn-event" to={`/map/${ev.id}`}>📍 Show on map</SiteLink>
          {ev.link && <ContentLink className="btn btn-ghost" href={ev.link}>{s.meta.linkLabel || 'Updates'}</ContentLink>}
        </div>
        <Blocks blocks={main} />
      </div>
      {side.length > 0 && <div className="event-side"><Blocks blocks={side} /></div>}
    </>
  )
}
