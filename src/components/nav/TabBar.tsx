import type { ReactNode } from 'react';
import { TAB_PATHS, type Tab } from '../../utils/paths.ts';
import { useApp } from '../../app/AppContext.ts';
import { STROKE } from './Header.tsx';

const TABS: { tab: Tab; label: string; icon: ReactNode }[] = [
  {
    tab: 'involved',
    label: 'Get involved',
    icon: (
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
    ),
  },
  {
    tab: 'map',
    label: 'Map',
    icon: <path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2zM9 4v14M15 6v14" />,
  },
  {
    tab: 'info',
    label: 'Rights & info',
    icon: (
      <path d="M12 3v18M5 7h14M7 7l-3 7a3 3 0 0 0 6 0L7 7zM17 7l-3 7a3 3 0 0 0 6 0l-3-7zM8 21h8" />
    ),
  },
];

/** Bottom tabs on phones; in the middle of the header on desktop. */
export function TabBar() {
  const { loc } = useApp();
  return (
    <nav
      className="z-20 row-4 grid grid-cols-3 border-t border-line bg-card pb-[env(safe-area-inset-bottom)] wide:fixed wide:top-0 wide:left-1/2 wide:z-30 wide:flex wide:h-top wide:-translate-x-1/2 wide:gap-1 wide:border-0 wide:bg-transparent wide:p-0"
      role="tablist"
      aria-label="Sections"
    >
      {TABS.map(({ tab, label, icon }) => (
        <a
          key={tab}
          href={TAB_PATHS[tab]}
          id={`tab-${tab}`}
          role="tab"
          aria-selected={loc.tab === tab}
          className="relative flex flex-col items-center justify-center gap-0.5 text-xs font-bold text-ink-2 no-underline aria-selected:text-lane wide:my-2 wide:flex-row wide:gap-2 wide:rounded-lg wide:px-4.5 wide:text-base wide:not-aria-selected:hover:bg-bg-2 wide:not-aria-selected:hover:text-ink wide:aria-selected:bg-lane-soft"
        >
          {/* The selected tab's bar along the top edge, on phones */}
          {loc.tab === tab && (
            <span className="absolute inset-x-3/10 top-0 h-0.75 rounded-b-sm bg-lane wide:hidden" />
          )}
          <svg viewBox="0 0 24 24" aria-hidden="true" className="size-5.5 wide:size-5" {...STROKE}>
            {icon}
          </svg>
          {label}
        </a>
      ))}
    </nav>
  );
}
