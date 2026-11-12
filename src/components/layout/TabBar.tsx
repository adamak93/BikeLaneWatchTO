/* The three tabs: a bar along the bottom on phones, in the header on desktop (layout.css). */
import type { Tab } from '../../types/tab'
import { TAB_PATHS } from '../../constants/tabs'
import { SiteLink } from './SiteLink'

const TABS: { id: Tab; label: string; icon: string }[] = [
  {
    id: 'involved',
    label: 'Get involved',
    icon: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75',
  },
  { id: 'map', label: 'Map', icon: 'M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2zM9 4v14M15 6v14' },
  {
    id: 'info',
    label: 'Rights & info',
    icon: 'M12 3v18M5 7h14M7 7l-3 7a3 3 0 0 0 6 0L7 7zM17 7l-3 7a3 3 0 0 0 6 0l-3-7zM8 21h8',
  },
]

export function TabBar({ active }: { active: Tab }) {
  return (
    <nav className="tabs" role="tablist" aria-label="Sections">
      {TABS.map((t) => (
        <SiteLink key={t.id} to={TAB_PATHS[t.id]} id={`tab-${t.id}`} role="tab" aria-selected={t.id === active}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d={t.icon} /></svg>
          {t.label}
        </SiteLink>
      ))}
    </nav>
  )
}
