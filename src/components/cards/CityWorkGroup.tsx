/* All City work cards in a list that opens and closes. Ported from cityWorkSection() in site/js/map/city-work.js.
 * `open` is kept by the parent, so it stays open when the list redraws and opens when a City work line
 * on the map is picked.
 */
import type { CityWork } from '../../types/works'
import { CityWorkCard } from './CityWorkCard'

type CityWorkGroupProps = {
  items: CityWork[]
  open: boolean
  onOpenChange: (open: boolean) => void
  focusedId?: string | null
  onFly: (id: string) => void
}

export function CityWorkGroup({ items, open, onOpenChange, focusedId, onFly }: CityWorkGroupProps) {
  if (!items.length) return null
  return (
    <details className="city-group" open={open} onToggle={(e) => onOpenChange(e.currentTarget.open)}>
      <summary className="list-head">City work on these streets ({items.length})</summary>
      <div className="city-cards">
        <p className="small muted list-note">From the City's road permits (RoDARS), in the City's own words.</p>
        {items.map((w) => (
          <CityWorkCard key={w.id} work={w} focused={w.id === focusedId} onFly={onFly} />
        ))}
      </div>
    </details>
  )
}
