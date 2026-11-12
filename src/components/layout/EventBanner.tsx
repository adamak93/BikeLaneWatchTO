/* The banner for the next event, on every tab until it ends or the visitor closes it.
 * The parent picks which event to show and remembers which ones were closed.
 */
import type { SiteEvent } from '../../types/event'
import { SiteLink } from './SiteLink'

type EventBannerProps = {
  event: Pick<SiteEvent, 'banner' | 'section' | 'icon'> | null
  onClose: () => void
}

export function EventBanner({ event, onClose }: EventBannerProps) {
  if (!event) return null
  return (
    <div className="event-banner">
      {/* data-icon is shown before the text by layout.css */}
      <SiteLink to={`/#${event.section}`} data-icon={event.icon || '🚲'}>{event.banner}</SiteLink>
      <button type="button" aria-label="Hide this notice" onClick={onClose}>✕</button>
    </div>
  )
}
