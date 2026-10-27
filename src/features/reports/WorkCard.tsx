// A stretch of removal work: its status, who says so, and when.
import { fmtDay } from '../../shared/core.ts';
import { workPeriod } from '../../shared/sources.ts';
import type { WorkItem } from '../../app/appContext.ts';
import { Button } from '../../app/ui/Button.tsx';
import { WorkPill } from '../../app/ui/Pill.tsx';
import { SourceList } from './SourceList.tsx';
import s from './reports.module.css';

function when({ work, status }: WorkItem) {
  const { start, end } = workPeriod(work);
  if (status === 'scheduled') return start ? `starts ${fmtDay(start)}` : '';
  if (status === 'ended') return end ? `ended ${fmtDay(end)}` : '';
  return start ? `since ${fmtDay(start)}` : '';
}

export function WorkCard({
  item,
  now,
  focused,
  onMap,
  onShare,
}: {
  item: WorkItem;
  now: number;
  focused: boolean;
  onMap: () => void;
  onShare: () => void;
}) {
  const { work, status } = item;
  return (
    <article
      className={`${s.card} ${s.works} ${s[`w-${status}`] ?? ''} ${focused ? s.focused : ''}`}
      data-id={work.id}
    >
      <div className={s.top}>
        <div>
          <WorkPill status={status} />
          <div className={s.title}>{work.title}</div>
        </div>
        <span className="small muted">{when(item)}</span>
      </div>
      {work.details && <p className={s.details}>{work.details}</p>}
      {work.permit?.contractor && <div className={s.by}>Contractor: {work.permit.contractor}</div>}
      <SourceList sources={work.sources} now={now} />
      <div className={s.actions}>
        {work.latlngs.length > 1 && (
          <Button small onClick={onMap}>
            📍 Map
          </Button>
        )}
        <Button small onClick={onShare}>
          Share
        </Button>
      </div>
    </article>
  );
}
