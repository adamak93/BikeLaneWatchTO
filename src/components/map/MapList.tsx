/* The map's list while live reports are on: events, removal work, crew reports, ended permits, lanes
 * already removed, then the City work list.
 */
import { CONFIG } from '../../constants/config'
import type { SiteEvent } from '../../types/event'
import type { Report } from '../../types/report'
import type { CityWork, RemovedLane, Work } from '../../types/works'
import { listedReports, pendingCount } from '../../utils/reports'
import { CityWorkGroup } from '../cards/CityWorkGroup'
import { EventCard } from '../cards/EventCard'
import { RemovedCard } from '../cards/RemovedCard'
import { ReportCard } from '../cards/ReportCard'
import { WorksCard } from '../cards/WorksCard'
import { Button } from '../ui/Button'

type MapListProps = {
  events: SiteEvent[]
  works: Work[]
  removed: RemovedLane[]
  reports: Report[]
  cityWork: CityWork[]
  showPending: boolean
  focusedId: string | null
  cityOpen: boolean
  onCityOpenChange: (open: boolean) => void
  onFly: (id: string) => void
  onShare: (id: string) => void
  onShowPending: () => void
}

export function MapList(p: MapListProps) {
  const listed = listedReports(p.reports, CONFIG.EXPIRE_HOURS, p.showPending)
  const hiddenPending = p.showPending ? 0 : pendingCount(p.reports, CONFIG.EXPIRE_HOURS)
  const current = p.works.filter((w) => w.status !== 'ended')
  const ended = p.works.filter((w) => w.status === 'ended')
  const card = { onFly: p.onFly, onShare: p.onShare }

  return (
    <>
      {p.events.map((ev) => <EventCard key={ev.id} event={ev} focused={ev.id === p.focusedId} onFly={p.onFly} />)}
      {current.map((w) => <WorksCard key={w.id} work={w} focused={w.id === p.focusedId} {...card} />)}

      {!listed.length && (
        <div className="empty">
          No {p.showPending ? '' : 'verified '}crew reports right now.<br />
          Seen a crew? Tap <b>＋ Report crew</b>.
          {hiddenPending > 0 && (
            <><br /><Button size="sm" style={{ marginTop: 8 }} onClick={p.onShowPending}>Show {hiddenPending} unverified</Button></>
          )}
        </div>
      )}
      {listed.map(({ report, status }) => (
        <ReportCard key={report.id} report={report} status={status} focused={report.id === p.focusedId} {...card} />
      ))}

      {ended.map((w) => <WorksCard key={w.id} work={w} focused={w.id === p.focusedId} {...card} />)}
      {p.removed.map((r) => <RemovedCard key={r.id} removed={r} focused={r.id === p.focusedId} {...card} />)}
      <CityWorkGroup items={p.cityWork} open={p.cityOpen} onOpenChange={p.onCityOpenChange} focusedId={p.focusedId} onFly={p.onFly} />
    </>
  )
}
