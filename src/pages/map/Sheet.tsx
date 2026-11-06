import { useEffect, useRef, type MouseEvent } from 'react';
import { useApp } from '../../app/AppContext.ts';
import { Content } from '../../components/content/Content.tsx';
import { summary } from '../../utils/reports.ts';
import { isWide } from '../../styles/theme.ts';
import { CityWorkSection, EventCard } from './cards.tsx';
import { Legend } from './MapKey.tsx';
import { ReportList } from './ReportList.tsx';
import { Button } from '../../components/ui/Button.tsx';
import { Chip } from '../../components/ui/Chip.tsx';
import { cn } from '../../utils/cn.ts';

/** The list beside the map: a pull-up sheet on phones, a docked sidebar on desktop (src/styles/map.css). */
export function Sheet() {
  const { live, reports, works, events, reportsLoaded, reportsFailed, sheetOpen, setSheetOpen, selectedId, showPending, setShowPending, openReport, map, select, showOnMap } = useApp(); // prettier-ignore
  const body = useRef<HTMLDivElement>(null);

  // Scroll the list (only the list: scrollIntoView would also shift the clipped map panel on phones)
  // to the highlighted card.
  useEffect(() => {
    const list = body.current;
    const card = selectedId
      ? list?.querySelector<HTMLElement>(`[data-id="${CSS.escape(selectedId)}"]`)
      : null;
    if (list && card)
      list.scrollTo({ top: card.offsetTop - list.offsetTop - 8, behavior: 'smooth' });
  }, [selectedId]);

  let title = 'Lanes at risk and City work';
  if (live) {
    const underway = works.filter((w) => w.status === 'active').length;
    title = reportsFailed
      ? "Couldn't load reports. Retrying soon."
      : reportsLoaded
        ? summary(reports, underway)
        : 'Loading reports…';
  }

  // Desktop: hovering a card shows its marker's label; clicking it highlights it and moves the map there.
  const cardAt = (e: MouseEvent) => (e.target as Element).closest<HTMLElement>('[data-id]');
  const onOver = (e: MouseEvent) => {
    const c = cardAt(e);
    if (c) map?.showTooltip(c.dataset.id!, true);
  };
  const onOut = (e: MouseEvent) => {
    const c = cardAt(e);
    if (c && !c.contains(e.relatedTarget as Node | null)) map?.showTooltip(c.dataset.id!, false);
  };
  const onClick = (e: MouseEvent) => {
    if (!isWide() || (e.target as Element).closest('a, button, summary')) return;
    const c = cardAt(e);
    if (c) {
      select(c.dataset.id!);
      showOnMap(c.dataset.id!);
    }
  };

  return (
    <div className={cn('sheet', sheetOpen && 'open')} id="sheet">
      <button
        className="sheet-handle"
        aria-expanded={sheetOpen}
        aria-controls="sightings"
        onClick={() => !isWide() && setSheetOpen(!sheetOpen)}
      >
        <span className="grip" aria-hidden="true" />
        <span>{title}</span>
      </button>
      {live && (
        <div className="side-tools">
          <Button variant="crew" block className="wide:mt-0" onClick={openReport}>
            ＋ Report a crew
          </Button>
          <div className="side-toggles">
            <Chip small aria-pressed={showPending} onClick={() => setShowPending(!showPending)}>
              Show unverified
            </Chip>
          </div>
        </div>
      )}
      {live ? (
        <div
          className="sheet-body"
          id="sightings"
          ref={body}
          onMouseOver={onOver}
          onMouseOut={onOut}
          onClick={onClick}
        >
          <ReportList />
        </div>
      ) : (
        // Live reports off: events, a note, and the City work on these streets.
        <div
          className="sheet-body"
          id="sightings"
          ref={body}
          onMouseOver={onOver}
          onMouseOut={onOut}
          onClick={onClick}
        >
          {events.length > 0 && (
            <div id="map-event">
              {events.map((ev) => (
                <EventCard key={ev.id} ev={ev} />
              ))}
            </div>
          )}
          <Content file="map/note.md" className="quiet" />
          <div id="city-work">
            <CityWorkSection />
          </div>
        </div>
      )}
      <a className="help-link" href="/">
        Want to help? Get involved →
      </a>
      <Legend />
    </div>
  );
}
