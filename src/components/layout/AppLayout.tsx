/* The frame around every page: header, event banner, the current page and the tab bar.
 * Ported from main.js and router.js in site/js/.
 *
 * The map is kept mounted on every tab and only hidden (see MapPage). The other pages come and go
 * through <Outlet />.
 */
import { useEffect, useState } from 'react'
import { Outlet, useLocation, useNavigate } from 'react-router'
import { CONFIG } from '../../constants/config'
import { DEMO } from '../../constants/mode'
import { TAB_PATHS } from '../../constants/tabs'
import { useActiveTab } from '../../hooks/useActiveTab'
import { useEvents } from '../../hooks/useEvents'
import { useInternalLinks } from '../../hooks/useInternalLinks'
import { useToast } from '../../hooks/useToast'
import { MapPage } from '../../pages/MapPage'
import type { TrustedSource } from '../../types/report'
import type { Tab } from '../../types/tab'
import { pathFromHash, withSearch } from '../../utils/paths'
import { share } from '../../utils/share'
import { store } from '../../utils/storage'
import { linkTo } from '../../utils/url'
import { DemoBanner } from './DemoBanner'
import { EventBanner } from './EventBanner'
import { Header } from './Header'
import { TabBar } from './TabBar'

const TITLES: Record<Tab, string> = { involved: '', map: 'Map', info: 'Rights & info' }

export function AppLayout() {
  const tab = useActiveTab()
  const { hash, search } = useLocation()
  const navigate = useNavigate()

  // The browser tab's title follows the tab.
  useEffect(() => {
    document.title = TITLES[tab] ? `${TITLES[tab]} · ${CONFIG.SITE_NAME}` : CONFIG.SITE_NAME
  }, [tab])

  // Old #hash links (#map, #info/removals, #cam/123) go to their real path.
  useEffect(() => {
    const legacy = hash && pathFromHash(hash)
    if (legacy) navigate(withSearch(legacy, search), { replace: true })
  }, [hash, search, navigate])

  // Section links (/info#legal-help, /#volunteer) scroll to that section. Sections that arrive later (content
  // still loading) scroll themselves: see useScrollToHash.
  useEffect(() => {
    if (tab === 'map' || !hash || pathFromHash(hash)) return
    const id = decodeURIComponent(hash.slice(1))
    requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ block: 'start' }))
  }, [tab, hash])

  // Demo mode: the striped banner needs room at the top (base.css).
  useEffect(() => {
    document.body.classList.toggle('is-demo', DEMO)
  }, [])

  // Links in HTML that React doesn't render (map popups, content) navigate in place too.
  useInternalLinks()

  // The banner: the soonest event this visitor hasn't closed (remembered per event, in this browser only).
  const events = useEvents()
  const [closed, setClosed] = useState<string[]>([])
  const bannerEvent = events.find((e) => !closed.includes(e.id) && !store.get(`banner:closed:${e.id}`, false)) ?? null
  const closeBanner = () => {
    if (!bannerEvent) return
    store.set(`banner:closed:${bannerEvent.id}`, true)
    setClosed([...closed, bannerEvent.id])
  }

  // Rights & info lists the trusted sources, which the map's live data finds.
  const [trustedSources, setTrustedSources] = useState<TrustedSource[]>([])

  const showToast = useToast()

  const shareSite = () =>
    share(
      CONFIG.SITE_NAME,
      linkTo(TAB_PATHS[tab]),
      "Help keep Toronto's bike lanes: volunteer, donate, see the lanes at risk and know your rights.",
      () => showToast('Link copied'),
    )

  return (
    <>
      {DEMO && <DemoBanner />}
      <Header siteName={CONFIG.SITE_NAME} onShare={shareSite} />
      <EventBanner event={bannerEvent} onClose={closeBanner} />
      <main>
        <Outlet context={{ trustedSources } satisfies PageContext} />
        <MapPage hidden={tab !== 'map'} onTrustedSources={setTrustedSources} />
      </main>
      <TabBar active={tab} />
    </>
  )
}

/** What the layout gives the pages (useOutletContext). */
export interface PageContext {
  trustedSources: TrustedSource[]
}
