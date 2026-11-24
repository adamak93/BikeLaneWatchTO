/* The frame every card in the map's list shares: a pill and title at the top, details, then buttons. */
import type { ReactNode } from 'react'
import { cx } from '../../utils/classNames'

type ItemCardProps = {
  /** Also set as data-id, so the list can find and scroll to the card. */
  id: string
  /** Extra classes for styling, like the report's status or "works". */
  className?: string
  pill: ReactNode
  title: ReactNode
  /** Small grey text on the right of the title, like "5 min. ago". */
  aside?: ReactNode
  /** Outlined: the card the visitor picked on the map. */
  focused?: boolean
  actions?: ReactNode
  children?: ReactNode
}

export function ItemCard({ id, className, pill, title, aside, focused, actions, children }: ItemCardProps) {
  return (
    <article className={cx('card', 'item', className, focused && 'focused')} data-id={id}>
      <div className="i-top">
        <div>
          {pill}
          <div className="i-title">{title}</div>
        </div>
        {aside && <span className="small muted">{aside}</span>}
      </div>
      {children}
      {actions && <div className="i-actions">{actions}</div>}
    </article>
  )
}
