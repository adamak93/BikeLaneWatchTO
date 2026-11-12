/* A small event card for the map's list. Ported from eventCards() in site/js/events.js.
 * (The full event on the landing page is rendered from its Markdown file, not by this card.)
 */
import type { SiteEvent } from '../../types/event'
import { fmtEventShort } from '../../utils/time'
import { Button } from '../ui/Button'
import { SiteLink } from '../layout/SiteLink'
import { ItemCard } from '../ui/ItemCard'
import { Pill } from '../ui/Pill'

type EventCardProps = {
  event: SiteEvent
  focused?: boolean
  onFly: (id: string) => void
}

export function EventCard({ event: ev, focused, onFly }: EventCardProps) {
  return (
    <ItemCard
      id={ev.id}
      className="event"
      focused={focused}
      pill={<Pill variant="event">{ev.kind}</Pill>}
      title={ev.title}
      actions={
        <>
          {ev.coords && <Button size="sm" onClick={() => onFly(ev.id)}>📍 Map</Button>}
          <SiteLink className="btn btn-ghost btn-sm" to={`/#${ev.section}`}>Details</SiteLink>
        </>
      }
    >
      <div className="i-meta">
        <span><b>{fmtEventShort(ev)}</b></span>
        <span>{ev.place}</span>
      </div>
    </ItemCard>
  )
}
