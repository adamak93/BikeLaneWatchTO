/* A round on/off toggle button (.chip in base.css), like "Unverified" and "Cameras" on the map. */
import type { ReactNode } from 'react'
import { cx } from '../../utils/classNames'

type ChipProps = {
  pressed: boolean
  onToggle: () => void
  /** sm: the smaller version in the desktop sidebar. */
  size?: 'sm'
  children: ReactNode
}

export function Chip({ pressed, onToggle, size, children }: ChipProps) {
  return (
    <button type="button" className={cx('chip', size && `chip-${size}`)} aria-pressed={pressed} onClick={onToggle}>
      {children}
    </button>
  )
}
