// The list of removal work and crew reports: a pull-up sheet on phones, a docked sidebar on desktop.
import { useEffect, useRef, useState } from 'react';
import { config } from '../../shared/config.ts';
import { titleOf } from '../../shared/titles.ts';
import { useApp } from '../../app/appContext.ts';
import { Button } from '../../app/ui/Button.tsx';
import { linkTo, share } from '../../lib/share.ts';
import { Legend } from './Legend.tsx';
import { orderReports, splitWorks, summary } from './logic.ts';
import { ReportCard } from './ReportCard.tsx';
import { WorkCard } from './WorkCard.tsx';
import s from './reports.module.css';

const isWide = () => matchMedia('(min-width: 900px)').matches;

export function ReportsSheet() {
  const { now, reports, works, loaded, error, focus, select, setHover, notify, setReportOpen } =
    useApp();
  const [open, setOpen] = useState(false);
  const list = useRef<HTMLDivElement>(null);
  const ordered = orderReports(reports);
  const { current, ended } = splitWorks(works);
  const focusedId = focus?.id ?? null;

  // Selected on the map or by a shared link: highlight the card and scroll only the list to it
  // (scrollIntoView would also shift the clipped map panel on phones).
  useEffect(() => {
    if (!focus) return;
    const el = list.current?.querySelector<HTMLElement>(`[data-id="${CSS.escape(focus.id)}"]`);
    if (el && list.current)
      list.current.scrollTo({ top: el.offsetTop - list.current.offsetTop - 8, behavior: 'smooth' });
  }, [focus]);

  // "📍 Map" on a phone: close the sheet so the map is visible.
  const showOnMap = (id: string) => {
    setOpen(false);
    select(id, 'list');
  };

  const shareItem = async (id: string, text: string) => {
    if ((await share(text, linkTo(`map/${encodeURIComponent(id)}`))) === 'copied')
      notify('Link copied');
  };

  const headline = error ?? (loaded ? summary(reports, works) : 'Loading reports…');

  return (
    <div className={`${s.sheet} ${open ? s.open : ''}`} data-sheet-open={open}>
      <button
        type="button"
        className={s.handle}
        aria-expanded={open}
        aria-controls="reports-list"
        onClick={() => !isWide() && setOpen((o) => !o)}
      >
        <span className={s.grip} aria-hidden="true" />
        <span data-testid="summary">{headline}</span>
      </button>
      <div className={s.sideTools}>
        <Button variant="crew" block onClick={() => setReportOpen(true)}>
          ＋ Report a crew
        </Button>
      </div>
      <div
        id="reports-list"
        ref={list}
        className={s.body}
        onMouseOver={(e) =>
          setHover((e.target as HTMLElement).closest<HTMLElement>('[data-id]')?.dataset.id ?? null)
        }
        onMouseLeave={() => setHover(null)}
        onClick={(e) => {
          // Desktop: clicking a card (not its buttons or links) shows it on the map.
          const t = e.target as HTMLElement;
          if (!isWide() || t.closest('a, button')) return;
          const id = t.closest<HTMLElement>('[data-id]')?.dataset.id;
          if (id) select(id, 'list');
        }}
      >
        {current.map((w) => (
          <WorkCard
            key={w.work.id}
            item={w}
            now={now}
            focused={focusedId === w.work.id}
            onMap={() => showOnMap(w.work.id)}
            onShare={() => shareItem(w.work.id, `🚧 Bike lane removal: ${w.work.title}`)}
          />
        ))}
        {loaded && !ordered.length && (
          <div className={s.empty}>
            No crew reports right now.
            <br />
            Seen a crew? Tap <b>＋ Report crew</b>.
          </div>
        )}
        {ordered.map((r) => (
          <ReportCard
            key={r.report.id}
            item={r}
            now={now}
            focused={focusedId === r.report.id}
            onMap={() => showOnMap(r.report.id)}
            onShare={() => shareItem(r.report.id, `Bike lane crew: ${titleOf(r.report)}`)}
          />
        ))}
        {ended.map((w) => (
          <WorkCard
            key={w.work.id}
            item={w}
            now={now}
            focused={focusedId === w.work.id}
            onMap={() => showOnMap(w.work.id)}
            onShare={() => shareItem(w.work.id, `Bike lane removal: ${w.work.title}`)}
          />
        ))}
        <p className={`small muted ${s.window}`}>
          Crew reports show for {config.REPORT_HOURS} hours after the time they give.
        </p>
      </div>
      <a className={s.helpLink} href="#info/involved">
        Want to help? Scout a shift or join the list →
      </a>
      <Legend />
    </div>
  );
}
