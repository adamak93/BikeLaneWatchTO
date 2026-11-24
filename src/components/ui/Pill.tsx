/* A small status label (.pill in base.css). */
import type { ReactNode } from 'react'

export type PillVariant = 'verified' | 'upcoming' | 'pending' | 'cleared' | 'works' | 'planned' | 'city' | 'event' | 'removed'

export function Pill({ variant, children }: { variant: PillVariant; children: ReactNode }) {
  return <span className={`pill pill-${variant}`}>{children}</span>
}
