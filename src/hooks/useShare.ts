import { linkTo, share } from '../utils/share'
import { useToast } from './useToast'

/**
 * Shares a page of this site, like shareLink('Traffic camera', '/cam/123'): the phone's share sheet, or
 * copies the link and says "Link copied" where there isn't one (desktop).
 */
export function useShare() {
  const toast = useToast()
  return (title: string, path: string, text = '') => share(title, linkTo(path), text, () => toast('Link copied'))
}
