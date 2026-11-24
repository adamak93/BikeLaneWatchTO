/* A stretch of removal work. */
import type { Work, WorkStatus } from '../../types/works'
import { fmtDay } from '../../utils/time'
import { permitLine, WORK_PILL, worksLinks } from '../../utils/works'
import { Button, LinkButton } from '../ui/Button'
import { ItemCard } from '../ui/ItemCard'
import { Pill } from '../ui/Pill'

const WHEN: Record<WorkStatus, (w: Work) => string> = {
  active: (w) => (w.start ? `since ${fmtDay(w.start)}` : ''),
  planned: (w) => `starts ${fmtDay(w.start)}`,
  ended: (w) => (w.end ? `ended ${fmtDay(w.end)}` : ''),
}

type WorksCardProps = {
  work: Work
  focused?: boolean
  onFly: (id: string) => void
  onShare: (id: string) => void
}

export function WorksCard({ work: w, focused, onFly, onShare }: WorksCardProps) {
  const pill = WORK_PILL[w.status]
  const permit = permitLine(w)
  return (
    <ItemCard
      id={w.id}
      className={`works ${w.status}`}
      focused={focused}
      pill={<Pill variant={pill.variant}>{pill.label}</Pill>}
      title={w.title}
      aside={WHEN[w.status](w)}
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
