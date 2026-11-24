/* A bike lane already taken out. */
import type { RemovedLane } from '../../types/works'
import { safeUrl } from '../../utils/url'
import { Button, LinkButton } from '../ui/Button'
import { ItemCard } from '../ui/ItemCard'
import { Pill } from '../ui/Pill'

type RemovedCardProps = {
  removed: RemovedLane
  focused?: boolean
  onFly: (id: string) => void
  onShare: (id: string) => void
}

export function RemovedCard({ removed: r, focused, onFly, onShare }: RemovedCardProps) {
  const href = safeUrl(r.source)
  return (
    <ItemCard
      id={r.id}
      className="removed"
      focused={focused}
      pill={<Pill variant="removed">Removed</Pill>}
      title={r.title}
      aside={r.when}
      actions={
        <>
          <Button size="sm" onClick={() => onFly(r.id)}>📍 Map</Button>
          <Button size="sm" onClick={() => onShare(r.id)}>Share</Button>
          {href && <LinkButton size="sm" href={href} external>Source ↗</LinkButton>}
        </>
      }
    >
      {r.details && <p className="small">{r.details}</p>}
    </ItemCard>
  )
}
