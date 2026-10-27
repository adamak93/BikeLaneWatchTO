// The parts around the content: header, tab bar, demo banner and toast.
import { useEffect, useState } from 'react';
import { config } from '../shared/config.ts';
import { linkTo, share } from '../lib/share.ts';
import { useApp } from './appContext.ts';
import type { Tab } from './useHashRoute.ts';
import s from './Chrome.module.css';

export function Header({ tab }: { tab: Tab }) {
  const { notify } = useApp();
  const onShare = async () => {
    const text =
      'Where are the bike lane removal crews in Toronto? Sourced live map and know-your-rights.';
    if ((await share(config.SITE_NAME, linkTo(tab), text)) === 'copied') notify('Link copied');
  };
  return (
    <header className={s.top}>
      <a className={s.brand} href="#map">
        <img src="icon.svg" alt="" width="28" height="28" />
        <span>{config.SITE_NAME}</span>
      </a>
      <button type="button" className={s.iconBtn} onClick={onShare} aria-label="Share this site">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 3v12M7 8l5-5 5 5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6" />
        </svg>
        <span>Share</span>
      </button>
    </header>
  );
}

export function TabBar({ tab }: { tab: Tab }) {
  return (
    <nav className={s.tabs} aria-label="Sections">
      <a href="#map" aria-current={tab === 'map' ? 'page' : undefined}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2zM9 4v14M15 6v14" />
        </svg>
        Map
      </a>
      <a href="#info" aria-current={tab === 'info' ? 'page' : undefined}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 3v18M5 7h14M7 7l-3 7a3 3 0 0 0 6 0L7 7zM17 7l-3 7a3 3 0 0 0 6 0l-3-7zM8 21h8" />
        </svg>
        Rights &amp; info
      </a>
    </nav>
  );
}

/** Sample data must never pass for real reports. */
export function DemoBanner() {
  return (
    <div className={s.demoBanner} role="alert">
      SAMPLE DATA: not real reports · <a href="./">Live site</a>
    </div>
  );
}

export function Toast() {
  const { toast } = useApp();
  // Each toast has a number; it shows until a timer marks that number as done.
  const [done, setDone] = useState(0);
  const shown = !!toast && toast.n !== done;
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setDone(toast.n), 2200);
    return () => clearTimeout(t);
  }, [toast]);
  return (
    <div className={`${s.toast} ${shown ? s.show : ''}`} role="status" aria-live="polite">
      {toast?.text}
    </div>
  );
}
