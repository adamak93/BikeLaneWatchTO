import { useApp } from '../../app/AppContext.ts';
import { isVisible, sortReports, statusOf } from '../../utils/reports.ts';
import { Button } from '../../components/ui/Button.tsx';
import { CityWorkSection, EventCard, ReportCard, WorksCard } from './cards.tsx';

/** The list while live reports are on: events, removal work, crew reports, ended permits, then other City work. */
export function ReportList() {
  const { reports, works, events, showPending, setShowPending } = useApp();
  const list = sortReports(reports.filter((r) => isVisible(r, showPending)));
  const pending = reports.filter((r) => statusOf(r) === 'pending').length;
  return (
    <>
      {events.map((ev) => (
        <EventCard key={ev.id} ev={ev} />
      ))}
      {works
        .filter((w) => w.status !== 'ended')
        .map((w) => (
          <WorksCard key={w.id} w={w} />
        ))}
      {!list.length && (
        <div className="empty">
          No {showPending ? '' : 'verified '}crew reports right now.
          <br />
          Seen a crew? Tap <b>＋ Report crew</b>.
          {!showPending && pending > 0 && (
            <>
              <br />
              <Button
                variant="ghost"
                size="sm"
                className="mt-2"
                onClick={() => setShowPending(true)}
              >
                Show {pending} unverified
              </Button>
            </>
          )}
        </div>
      )}
      {list.map((r) => (
        <ReportCard key={r.id} r={r} />
      ))}
      {works
        .filter((w) => w.status === 'ended')
        .map((w) => (
          <WorksCard key={w.id} w={w} />
        ))}
      <CityWorkSection />
    </>
  );
}
