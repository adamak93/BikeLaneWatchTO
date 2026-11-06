/* The small status label on cards and map popups. Popups are HTML strings, so they use pillClass(). */
import type { ReactNode } from 'react';

const KIND = {
  /** A verified crew report */
  verified: 'bg-crew text-crew-ink',
  upcoming: 'bg-lane-soft text-lane',
  pending: 'border-[1.5px] border-dashed border-pending text-ink-2',
  cleared: 'bg-bg-2 text-ink-2',
  /** Removal work underway */
  works: 'bg-works text-works-ink',
  /** Removal work scheduled */
  planned: 'border-[1.5px] border-dashed border-planned bg-card text-ink',
  city: 'bg-city-soft text-city',
  event: 'bg-event text-white',
};

export type PillKind = keyof typeof KIND;

export const pillClass = (kind: PillKind) =>
  `inline-block rounded-full px-2 py-0.5 text-xs font-extrabold whitespace-nowrap ${KIND[kind]}`;

export function Pill({ kind, children }: { kind: PillKind; children: ReactNode }) {
  return <span className={pillClass(kind)}>{children}</span>;
}
