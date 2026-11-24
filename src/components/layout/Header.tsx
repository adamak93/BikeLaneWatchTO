/* The top bar: the site's name and the Share button. On desktop, the tabs sit in here too (layout.css). */
import { SiteLink } from './SiteLink'

type HeaderProps = {
  siteName: string
  onShare: () => void
}

export function Header({ siteName, onShare }: HeaderProps) {
  return (
    <header className="top">
      <SiteLink className="brand" to="/">
        <img src="/icon.svg" alt="" width={28} height={28} />
        <span>{siteName}</span>
      </SiteLink>
      <button type="button" className="icon-btn" aria-label="Share this site" onClick={onShare}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 3v12M7 8l5-5 5 5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6" />
        </svg>
        <span>Share</span>
      </button>
    </header>
  )
}
