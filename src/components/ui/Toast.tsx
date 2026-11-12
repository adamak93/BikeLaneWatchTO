/* A short message that slides up at the bottom, like "Link copied" (.toast in base.css).
 * The parent hides it after a moment by setting `visible` to false, and keeps `message` so it fades out with its text.
 */
import { cx } from '../../utils/classNames'

export function Toast({ message, visible }: { message: string; visible: boolean }) {
  return (
    <div className={cx('toast', visible && 'show')} role="status" aria-live="polite">
      {message}
    </div>
  )
}
