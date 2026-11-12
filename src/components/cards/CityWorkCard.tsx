/* Regular City work on an at-risk street (water mains, repaving…), in the City's own words.
 * Ported from cityWorkCard() in site/js/map/city-work.js.
 */
import { useState } from 'react'
import type { CityWork } from '../../types/works'
import { CITY_RESTRICTIONS_MAP } from '../../constants/urls'
import { fmtDay } from '../../utils/time'
import { safeUrl } from '../../utils/url'
import { cityWorkDates, cityWorkStarted } from '../../utils/works'
import { Button, LinkButton } from '../ui/Button'
import { ItemCard } from '../ui/ItemCard'
import { Pill } from '../ui/Pill'

/** "City work", or "City work · starts Tue, Oct 13" before it begins. Also used in the map popup. */
export function CityWorkPill({ work }: { work: CityWork }) {
  return <Pill variant="city">{cityWorkStarted(work) ? 'City work' : `City work · starts ${fmtDay(work.start)}`}</Pill>
}

type CityWorkCardProps = {
  work: CityWork
  focused?: boolean
  onFly: (id: string) => void
}

export function CityWorkCard({ work: w, focused, onFly }: CityWorkCardProps) {
  // The description and contractor are hidden at first, to keep the list short.
  const [more, setMore] = useState(false)
  const hasMore = !!(w.details || w.contractor)

  return (
    <ItemCard
      id={w.id}
      className="city"
      focused={focused}
      pill={<CityWorkPill work={w} />}
      title={w.title}
      actions={
        <>
          <Button size="sm" onClick={() => onFly(w.id)}>📍 Map</Button>
          <LinkButton size="sm" href={safeUrl(w.source) || CITY_RESTRICTIONS_MAP} external>City map ↗</LinkButton>
        </>
      }
    >
      <div className="i-by">City permit: {cityWorkDates(w)}</div>
      {hasMore && (
        <>
          <button type="button" className="more-btn" aria-expanded={more} onClick={() => setMore(!more)}>
            {more ? 'Show less' : 'Show more'}
          </button>
          <div className="more" hidden={!more}>
            {w.details && <p className="small">{w.details}</p>}
            {w.contractor && <div className="i-by">Contractor: {w.contractor}</div>}
          </div>
        </>
      )}
    </ItemCard>
  )
}
