import type { ReportStatus, WorkStatus } from '../../shared/sources.ts';
import { REPORT_STATUS, WORK_STATUS } from '../../shared/sources.ts';
import s from './ui.module.css';

const REPORT_CLASS: Record<Exclude<ReportStatus, 'expired'>, string | undefined> = {
  confirmed: s['pill-confirmed'],
  upcoming: s['pill-upcoming'],
  unverified: s['pill-unverified'],
  cleared: s['pill-muted'],
};

const WORK_CLASS: Record<WorkStatus, string | undefined> = {
  confirmed: s['pill-works'],
  notice: s['pill-works'],
  permit: s['pill-permit'],
  scheduled: s['pill-planned'],
  ended: s['pill-muted'],
};

export function ReportPill({ status }: { status: Exclude<ReportStatus, 'expired'> }) {
  return <span className={`${s.pill} ${REPORT_CLASS[status]}`}>{REPORT_STATUS[status].label}</span>;
}

export function WorkPill({ status }: { status: WorkStatus }) {
  const icon = WORK_STATUS[status].current ? '🚧 ' : '';
  return (
    <span className={`${s.pill} ${WORK_CLASS[status]}`}>
      {icon}
      {WORK_STATUS[status].label}
    </span>
  );
}
