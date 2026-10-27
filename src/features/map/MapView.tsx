// The main map. The only component that talks to the map renderer (vector-map.js): the rest of the
// app passes data in and gets clicks back. The planned map rework replaces what's inside this folder
// and keeps these props.
import { useEffect, useRef } from 'react';
import { config } from '../../shared/config.ts';
import { esc, fmtDay, relTime } from '../../shared/core.ts';
import {
  REPORT_STATUS,
  SOURCE_NAMES,
  WORK_STATUS,
  workPeriod,
  type WorkStatus,
} from '../../shared/sources.ts';
import type { LatLng, Report, Work } from '../../shared/types.ts';
import type { Focus, ReportItem, WorkItem } from '../../app/appContext.ts';
import { titleOf } from '../../shared/titles.ts';
import { VectorMap, type Overlay } from './vector-map.js';

/** Line style per works status (classes in app/global.css). */
const WORK_LINE: Record<WorkStatus, string> = {
  confirmed: 'vm-works',
  notice: 'vm-works',
  permit: 'vm-works vm-permit',
  scheduled: 'vm-works vm-planned',
  ended: 'vm-ended',
};

const cssVar = (n: string) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const isWide = () => matchMedia('(min-width: 900px)').matches;

function reportPopup(r: Report, status: ReportItem['status']) {
  return `<div class="pop-t">${esc(titleOf(r))}</div><div>${esc(REPORT_STATUS[status].label)} · ${esc(relTime(new Date(r.when)))}</div>`;
}

function workPopup(w: Work, status: WorkStatus) {
  const { start, end } = workPeriod(w);
  const dates = start ? `${fmtDay(start)}${end ? ` – ${fmtDay(end)}` : ''}` : '';
  const sources = w.sources
    .map((s) =>
      s.url
        ? `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(SOURCE_NAMES[s.kind])} ↗</a>`
        : esc(SOURCE_NAMES[s.kind]),
    )
    .join(' · ');
  return `<div class="pop-t">${esc(WORK_STATUS[status].label)}</div><div>${esc(w.title)}</div>${dates ? `<div class="small muted">${esc(dates)}</div>` : ''}<span class="pop-src">Source: ${sources}</span>`;
}

export interface MapViewProps {
  reports: ReportItem[];
  works: WorkItem[];
  focus: Focus | null;
  hoverId: string | null;
  /** False while another tab is showing, so the map can resize when it comes back. */
  visible: boolean;
  onSelect: (id: string) => void;
  /** Lets other features open their own map at the same place (the report form's pin map). */
  viewRef?: React.RefObject<(() => { center: LatLng; zoom: number }) | null>;
  /** Positions the map in its parent. */
  className?: string;
}

export function MapView({
  reports,
  works,
  focus,
  hoverId,
  visible,
  onSelect,
  viewRef,
  className,
}: MapViewProps) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<VectorMap | null>(null);
  const workLines = useRef(new Map<string, Overlay>());
  const markers = useRef(new Map<string, Overlay>());
  const onSelectRef = useRef(onSelect);
  useEffect(() => {
    onSelectRef.current = onSelect;
  }, [onSelect]);

  // Create the map.
  useEffect(() => {
    const node = el.current!;
    void VectorMap.load('map/', __BASEMAP_VERSION__);
    const m = new VectorMap(node, {
      center: config.MAP_CENTER,
      zoom: config.MAP_ZOOM,
      locate: true,
      label: 'Map of crew reports and removal work',
    });
    m.layer('works'); // draw order: works under reports
    m.layer('items');
    map.current = m;
    if (viewRef) viewRef.current = () => ({ center: m.getCenter(), zoom: m.getZoom() });
    return () => {
      // The renderer has no destroy(); emptying the element is enough (React's dev mode mounts twice).
      node.replaceChildren();
      map.current = null;
    };
  }, [viewRef]);

  // Removal work.
  useEffect(() => {
    const m = map.current!;
    m.clearLayer('works');
    workLines.current.clear();
    for (const { work: w, status } of works) {
      if (w.latlngs.length < 2) continue;
      const line = m
        .polyline('works', w.latlngs, { className: WORK_LINE[status] })
        .bindTooltip(`${WORK_STATUS[status].current ? '🚧 ' : ''}${w.title}`)
        .bindPopup(() => workPopup(w, status))
        .on('click', () => onSelectRef.current(w.id));
      workLines.current.set(w.id, line);
    }
  }, [works]);

  // Crew reports, then fit the view to them unless the person has moved the map.
  useEffect(() => {
    const m = map.current!;
    m.clearLayer('items');
    markers.current.clear();
    const pts: LatLng[] = [];
    for (const { report: r, status } of reports) {
      if (!r.coords) continue;
      const faded = status === 'unverified' || status === 'cleared';
      const color = cssVar(faded ? '--pending' : '--crew');
      const marker = m
        .marker('items', r.coords, {
          r: status === 'unverified' ? 9 : 12,
          fill: color,
          stroke: color,
          strokeWidth: 3,
          fillOpacity: status === 'unverified' ? 0.15 : status === 'cleared' ? 0.35 : 0.85,
          dash: status === 'unverified' ? '4 4' : null,
        })
        .bindPopup(reportPopup(r, status))
        .bindTooltip(titleOf(r))
        .on('click', () => onSelectRef.current(r.id));
      markers.current.set(r.id, marker);
      pts.push(r.coords);
    }
    if (pts.length) {
      for (const { work, status } of works)
        if (WORK_STATUS[status].rank <= WORK_STATUS.permit.rank) pts.push(...work.latlngs);
    }
    if (pts.length && !m.userMoved) {
      const wide = isWide(); // phones: keep markers clear of the peeking sheet
      m.fitBounds(pts, {
        paddingTopLeft: wide ? [60, 60] : [40, 70],
        paddingBottomRight: wide ? [60, 60] : [40, 100],
        maxZoom: 15,
      });
    }
  }, [reports, works]);

  // Something was selected in the list or by a shared link: show it on the map.
  useEffect(() => {
    const m = map.current!;
    if (!focus || focus.from === 'map') return;
    const work = works.find((w) => w.work.id === focus.id)?.work;
    const report = reports.find((r) => r.report.id === focus.id)?.report;
    const wide = isWide();
    if (work && work.latlngs.length > 1) {
      m.userMoved = true;
      m.fitBounds(work.latlngs, {
        paddingTopLeft: wide ? [80, 80] : [40, 90],
        paddingBottomRight: wide ? [80, 80] : [40, 120],
        maxZoom: 16,
      });
      const t = setTimeout(() => workLines.current.get(work.id)?.openPopup(), 150);
      return () => clearTimeout(t);
    }
    if (report?.coords) {
      m.userMoved = true;
      m.flyTo(report.coords, 16);
      const t = setTimeout(() => markers.current.get(report.id)?.openPopup(), 700);
      return () => clearTimeout(t);
    }
    // Only react to new selections, not to data refreshes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus]);

  // Hovering a card on desktop shows its tooltip on the map.
  useEffect(() => {
    if (!hoverId) return;
    const o = markers.current.get(hoverId) ?? workLines.current.get(hoverId);
    o?.openTooltip();
    return () => {
      o?.closeTooltip();
    };
  }, [hoverId]);

  useEffect(() => {
    if (visible) requestAnimationFrame(() => map.current?.invalidateSize());
  }, [visible]);

  // The renderer positions its own element absolutely, so it sits inside a positioned wrapper.
  return (
    <div className={className}>
      <div ref={el} data-testid="map" />
    </div>
  );
}
