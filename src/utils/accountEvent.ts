/* An atmo.rsvp event from the site's account (src/lib/bluesky/events.ts) → the same kind of event as the files in
 * src/content/events/ make, so cards, pins and the banner show it the same way. */
import type { AccountEvent } from '../lib/bluesky/events'
import type { Inline, Section } from '../lib/markdown'
import type { UpcomingEvent } from '../types/event'
import { fmtEventShort } from './time'

/** An account event → an event like the files make. Its description becomes the text under it. */
export function toUpcoming(a: AccountEvent): UpcomingEvent {
  const section = `rsvp-${a.rkey}`
  const starts = new Date(a.starts)
  const content: Section = {
    file: `atmo.rsvp event ${a.rkey}`,
    title: a.name,
    id: section,
    updated: null,
    layout: 'event',
    meta: a.url ? { linkLabel: 'RSVP' } : {},
    blocks: a.description.map((p) => ({
      t: 'p',
      c: p.map((r): Inline => (r.href ? { t: 'link', href: r.href, c: [{ t: 'text', v: r.text }] } : { t: 'text', v: r.text })),
    })),
  }
  return {
    id: `event-${section}`,
    section,
    title: a.name,
    kind: 'Event',
    icon: null,
    starts,
    ride: null,
    ends: new Date(a.ends),
    place: a.place,
    at: null,
    coords: a.coords,
    address: a.address,
    link: a.url,
    banner: `${a.name} · ${fmtEventShort({ starts, ride: null })}`,
    content,
  }
}
