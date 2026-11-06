import { CONFIG } from '../../config.ts';
import { TAB_PATHS } from '../../utils/paths.ts';
import { linkTo, share } from '../../utils/share.ts';
import { useApp } from '../../app/AppContext.ts';

/** The line-icon look shared with the tab bar's icons. */
export const STROKE = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
} as const;

export function Header() {
  const { loc, notify } = useApp();
  const onShare = async () => {
    const msg = await share(
      CONFIG.SITE_NAME,
      linkTo(TAB_PATHS[loc.tab]),
      "Help keep Toronto's bike lanes: volunteer, donate, see the lanes at risk and know your rights.",
    );
    if (msg) notify(msg);
  };
  return (
    <header className="z-20 row-1 flex items-center justify-between border-b border-line bg-card pr-3 pl-3.5 wide:pr-5 wide:pl-6">
      <a
        className="flex items-center gap-2 text-base font-extrabold text-ink no-underline wide:text-lg"
        href="/"
      >
        <img src="/icon.svg" alt="" width="28" height="28" />
        <span>{CONFIG.SITE_NAME}</span>
      </a>
      <button
        className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-lg border-0 bg-transparent px-2.5 py-2 text-sm font-semibold text-ink active:bg-bg-2"
        aria-label="Share this site"
        onClick={onShare}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true" className="size-5" {...STROKE}>
          <path d="M12 3v12M7 8l5-5 5 5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6" />
        </svg>
        <span>Share</span>
      </button>
    </header>
  );
}
