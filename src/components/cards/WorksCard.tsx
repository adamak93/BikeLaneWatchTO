/* A stretch of removal work. Ported from worksCard() in site/js/map/works.js. */
import type { ReactNode } from 'react'
import type { Work, WorkStatus } from '../../types/works'
import { fmtDay } from '../../utils/time'
import { permitLine, worksLinks } from '../../utils/works'
import { Button, LinkButton } from '../ui/Button'
import { ItemCard } from '../ui/ItemCard'
import { Pill } from '../ui/Pill'

const LOOK: Record<WorkStatus, { pill: ReactNode; when: (w: Work) => string }> = {
  active: { pill: <Pill variant="works">🚧 Removal underway</Pill>, when: (w) => (w.start ? `since ${fmtDay(w.start)}` : '') },
  planned: { pill: <Pill variant="planned">🚧 Scheduled</Pill>, when: (w) => `starts ${fmtDay(w.start)}` },
  ended: { pill: <Pill variant="cleared">Permit ended</Pill>, when: (w) => (w.end ? `ended ${fmtDay(w.end)}` : '') },
}

type WorksCardProps = {
  work: Work
  focused?: boolean
  onFly: (id: string) => void
  onShare: (id: string) => void
}

export function WorksCard({ work: w, focused, onFly, onShare }: WorksCardProps) {
  const look = LOOK[w.status]
  const permit = permitLine(w)
  return (
    <ItemCard
      id={w.id}
      className={`works ${w.status}`}
      focused={focused}
      pill={look.pill}
      title={w.title}
      aside={look.when(w)}
      actions={
        <>
          <Button size="sm" onClick={() => onFly(w.id)}>📍 Map</Button>
          <Button size="sm" onClick={() => onShare(w.id)}>Share</Button>
          {worksLinks(w).map((l) => (
            <LinkButton key={l.label} size="sm" href={l.href} external>{l.label} ↗</LinkButton>
          ))}
        </>
      }
    >
      {w.details && <p className="small">{w.details}</p>}
      {permit && <div className="i-by">{permit}</div>}
    </ItemCard>
  )
}
