/* The "Unverified" and "Cameras" toggles. Phones: chips floating over the map. Desktop: smaller
 * chips in the sidebar, with longer labels. CSS shows one set or the other.
 */
import { Chip } from '../ui/Chip'

type LayerTogglesProps = {
  placement: 'map' | 'sidebar'
  /** Live reports are on, so the "Unverified" toggle applies. */
  live: boolean
  showPending: boolean
  showCams: boolean
  onTogglePending: () => void
  onToggleCams: () => void
}

export function LayerToggles({ placement, live, showPending, showCams, onTogglePending, onToggleCams }: LayerTogglesProps) {
  const side = placement === 'sidebar'
  const size = side ? 'sm' : undefined
  return (
    <div className={side ? 'side-toggles' : 'map-chips'}>
      {live && (
        <Chip size={size} pressed={showPending} onToggle={onTogglePending}>
          {side ? 'Show unverified' : 'Unverified'}
        </Chip>
      )}
      <Chip size={size} pressed={showCams} onToggle={onToggleCams}>
        {side ? '📷 Traffic cameras' : '📷 Cameras'}
      </Chip>
    </div>
  )
}
