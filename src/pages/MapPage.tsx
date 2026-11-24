/* The map, at /map, /map/<id> (a report or stretch of work) and /cam/<id> (a camera over the map).
 *
 * AppLayout keeps this page mounted on every tab and only hides it, so the map keeps its position and
 * doesn't download and draw the basemap again each time someone comes back to the tab.
 *
 * The data hooks load everything; the layers draw it on the map and the list shows it as cards. Tapping
 * something on the map highlights its card; "📍 Map" on a card shows it on the map.
 */
import { useEffect, useEffectEvent, useRef, useState, type MouseEvent } from 'react'
import { useLocation, useMatch, useNavigate } from 'react-router'
import { CONFIG } from '../constants/config'
import { MAP_LAYERS } from '../constants/map'
import { LIVE } from '../constants/mode'
import { useCameras } from '../hooks/useCameras'
import { useEvents } from '../hooks/useEvents'
import { useCityWork } from '../hooks/useCityWork'
import { useLiveData } from '../hooks/useLiveData'
import { useRemoved } from '../hooks/useRemoved'
import { useSheetDrag } from '../hooks/useSheetDrag'
import { useStoredState } from '../hooks/useStoredState'
import { useShare } from '../hooks/useShare'
import { useWorks } from '../hooks/useWorks'
import type { VectorMap } from '../lib/vector-map'
import type { Camera } from '../types/camera'
import type { SiteEvent } from '../types/event'
import type { Report, TrustedSource } from '../types/report'
import type { CityWork, RemovedLane, Work } from '../types/works'
import { cx } from '../utils/classNames'
import { isWide } from '../utils/media'
import { withSearch } from '../utils/paths'
import { liveSummary, titleOf } from '../utils/reports'
import { CityWorkGroup } from '../components/cards/CityWorkGroup'
import { EventCard } from '../components/cards/EventCard'
import { RemovedCard } from '../components/cards/RemovedCard'
import { SiteLink } from '../components/layout/SiteLink'
import { CameraDialog } from '../components/map/CameraDialog'
import { FrameAtRisk } from '../components/map/FrameAtRisk'
import { LayerToggles } from '../components/map/LayerToggles'
import { MapKey } from '../components/map/MapKey'
import { MapLegend } from '../components/map/MapLegend'
import { MapList } from '../components/map/MapList'
import { MapView } from '../components/map/MapView'
import { ReportButton } from '../components/map/ReportButton'
import { ReportDialog, type MapViewport } from '../components/map/ReportDialog'
import { CameraLayer } from '../components/map/layers/CameraLayer'
import { CityWorkLayer } from '../components/map/layers/CityWorkLayer'
import { EventLayer } from '../components/map/layers/EventLayer'
import { RemovedLayer } from '../components/map/layers/RemovedLayer'
import { ReportsLayer } from '../components/map/layers/ReportsLayer'
import { WorksLayer } from '../components/map/layers/WorksLayer'
import { Content } from '../components/content/Content'

/** Anything with a card in the list and a place on the map. */
type Item = Report | Work | RemovedLane | CityWork | SiteEvent
type MapPageProps = {
  hidden: boolean
  /** The trusted sources, once known, for the list on Rights & info. */
  onTrustedSources?: (sources: TrustedSource[]) => void
}

export function MapPage({ hidden, onTrustedSources }: MapPageProps) {
  const navigate = useNavigate()
  const { search } = useLocation()
  const shareLink = useShare()
  const [map, setMap] = useState<VectorMap | null>(null)

  // The visitor's choices, remembered in this browser.
  const [pendingPref, setPendingPref] = useStoredState('pref:pending', false)
  const showPending = LIVE && pendingPref
  const [showCams, setShowCams] = useStoredState('pref:cams', false)

  const [sheetOpen, setSheetOpen] = useState(false)
  const { sheetRef, handleProps: sheetHandle } = useSheetDrag(sheetOpen, setSheetOpen)
  const [focusedId, setFocusedId] = useState<string | null>(null)
  const [cityOpen, setCityOpen] = useState(false)

  // Data
  const cameras = useCameras()
  const cityWork = useCityWork()
  const live = useLiveData(LIVE, showPending)
  const works = useWorks(live.permits, LIVE)
  const removed = useRemoved()
  const reportTrustedSources = useEffectEvent((s: TrustedSource[]) => onTrustedSources?.(s))
  useEffect(() => { reportTrustedSources(live.trustedSources) }, [live.trustedSources])
  const events = useEvents()
  const hasEvent = events.length > 0

  const findItem = (id: string): Item | undefined =>
    live.reports.find((x) => x.id === id) || works.find((x) => x.id === id) || removed.find((x) => x.id === id) || cityWork.find((x) => x.id === id) || events.find((x) => x.id === id)

  /** Marks a card as picked (and opens the City work list if it's in there). The list scrolls to it below. */
  const select = (id: string) => {
    setFocusedId(id)
    if (cityWork.some((w) => w.id === id)) setCityOpen(true)
  }

  /** Shows an item on the map: a whole stretch of work, or flies to a point, then opens its popup. */
  const focusOnMap = (id: string) => {
    const x = findItem(id)
    if (!x || !map) return
    setSheetOpen(false)
    map.markMoved()
    if ('latlngs' in x) {
      const wide = isWide()
      map.fitBounds(x.latlngs, { paddingTopLeft: wide ? [80, 80] : [40, 90], paddingBottomRight: wide ? [80, 80] : [40, 120], maxZoom: 16 })
      setTimeout(() => map.overlayById(id)?.openPopup(), 150)
    } else if (x.coords) {
      map.flyTo(x.coords, 16)
      setTimeout(() => map.overlayById(id)?.openPopup(), 700) // after the flight
    }
  }

  const fly = (id: string) => {
    select(id)
    focusOnMap(id)
  }

  const shareItem = (id: string) => {
    const x = findItem(id)
    if (!x) return
    const title = removed.includes(x as RemovedLane) ? `Bike lane removed: ${(x as RemovedLane).title}`
      : 'latlngs' in x ? `🚧 Bike lane removal underway: ${x.title}`
      : `Bike lane crew: ${titleOf(x as Report)}`
    shareLink(title, `/map/${encodeURIComponent(id)}`)
  }

  // The picked card scrolls into view. Only the list scrolls: scrollIntoView would also shift the clipped
  // map panel on phones.
  useEffect(() => {
    if (!focusedId) return
    const el = document.querySelector<HTMLElement>(`#panel-map [data-id="${CSS.escape(focusedId)}"]`)
    const list = el?.closest<HTMLElement>('.sheet-body')
    if (el && list) list.scrollTo({ top: el.offsetTop - list.offsetTop - 8, behavior: 'smooth' })
  }, [focusedId, cityOpen])

  // /map/<id>: once that item has loaded, show it. (It may arrive after the page opens.)
  const routeId = useMatch('/map/:id')?.params.id
  const routeItemLoaded = !!routeId && !!findItem(routeId)
  const focusedRoute = useRef<string | null>(null)
  const focusFromRoute = useEffectEvent((id: string) => {
    focusedRoute.current = id
    select(id)
    focusOnMap(id)
  })
  useEffect(() => {
    if (!routeId) { focusedRoute.current = null; return }
    if (!map || hidden || !routeItemLoaded || focusedRoute.current === routeId) return
    const frame = requestAnimationFrame(() => focusFromRoute(routeId)) // after the map has its size
    return () => cancelAnimationFrame(frame)
  }, [routeId, routeItemLoaded, map, hidden])

  // /cam/<id>: that camera, over the map.
  const camId = useMatch('/cam/:id')?.params.id
  const camera = camId ? cameras.find((c) => String(c.id) === camId) ?? null : null
  const closeCamera = () => navigate(withSearch('/map', search), { replace: true })
  const showCameraOnMap = (c: Camera) => {
    closeCamera()
    setShowCams(true)
    setTimeout(() => map?.markMoved().flyTo([c.lat, c.lng], 17), 50)
  }
  const shareCamera = (c: Camera) => shareLink(`Traffic camera: ${c.name}`, `/cam/${c.id}`)

  // Desktop: hovering a card shows its marker's tooltip; clicking the card shows it on the map.
  const cardAt = (e: MouseEvent) => (e.target as Element).closest<HTMLElement>('[data-id]')
  const listEvents = {
    onMouseOver: (e: MouseEvent) => { const c = cardAt(e); if (c && map) map.overlayById(c.dataset.id!)?.openTooltip() },
    onMouseOut: (e: MouseEvent) => {
      const c = cardAt(e)
      if (c && map && !c.contains(e.relatedTarget as Node | null)) map.overlayById(c.dataset.id!)?.closeTooltip()
    },
    onClick: (e: MouseEvent) => {
      if (!isWide() || (e.target as Element).closest('a, button, summary')) return
      const c = cardAt(e)
      if (c) fly(c.dataset.id!)
    },
  }

  // "Report a crew": the form's small map starts where the main map is.
  const [reportView, setReportView] = useState<MapViewport | null>(null)
  const openReport = () => setReportView({ center: map?.getCenter() ?? CONFIG.MAP_CENTER, zoom: map?.getZoom() ?? CONFIG.MAP_ZOOM })

  const toggles = {
    live: LIVE,
    showPending,
    showCams,
    onTogglePending: () => setPendingPref(!pendingPref),
    onToggleCams: () => setShowCams(!showCams),
  }

  const summary = !LIVE
    ? 'Lanes at risk and City work'
    : live.failed ? "Couldn't load reports. Retrying soon."
    : !live.loaded ? 'Loading reports…'
    : liveSummary(live.reports, works, CONFIG.EXPIRE_HOURS)

  const cityGroup = (
    <CityWorkGroup items={cityWork} open={cityOpen} onOpenChange={setCityOpen} focusedId={focusedId} onFly={fly} />
  )

  return (
    <section className="panel panel-map" id="panel-map" role="tabpanel" aria-labelledby="tab-map" hidden={hidden}>
      <MapView
        id="map-view"
        center={CONFIG.MAP_CENTER}
        zoom={CONFIG.MAP_ZOOM}
        // The ◎ "show my location" button only helps with finding crews nearby, so only with live reports.
        locate={LIVE}
        label={LIVE ? 'Map of crew reports' : 'Map of the bike lanes at risk'}
        layers={MAP_LAYERS}
        onMapChange={setMap}
      >
        <FrameAtRisk active={!hidden} live={LIVE} />
        <RemovedLayer removed={removed} onSelect={select} />
        <CityWorkLayer items={cityWork} onSelect={select} />
        {LIVE && <WorksLayer works={works} onSelect={select} />}
        <CameraLayer cameras={cameras} visible={showCams} />
        {LIVE && <ReportsLayer reports={live.reports} works={works} showPending={showPending} onSelect={select} />}
        <EventLayer events={events} onSelect={select} />
      </MapView>
      <MapKey live={LIVE} hasEvent={hasEvent} />
      <LayerToggles placement="map" {...toggles} />
      {LIVE && <ReportButton placement="map" onClick={openReport} />}

      {/* Phones: a sheet pulled up from the bottom (drag or tap the handle). Desktop: a sidebar (map.css). */}
      <div className={cx('sheet', sheetOpen && 'open')} ref={sheetRef}>
        <button
          type="button"
          className="sheet-handle"
          aria-expanded={sheetOpen}
          aria-controls="sightings"
          {...sheetHandle}
        >
          <span className="grip" aria-hidden="true" />
          <span>{summary}</span>
        </button>
        <div className="side-tools">
          {LIVE && <ReportButton placement="sidebar" onClick={openReport} />}
          <LayerToggles placement="sidebar" {...toggles} />
        </div>

        {LIVE ? (
          <div className="sheet-body" id="sightings" {...listEvents}>
            <MapList
              events={events}
              works={works}
              removed={removed}
              reports={live.reports}
              cityWork={cityWork}
              showPending={showPending}
              focusedId={focusedId}
              cityOpen={cityOpen}
              onCityOpenChange={setCityOpen}
              onFly={fly}
              onShare={shareItem}
              onShowPending={() => setPendingPref(true)}
            />
          </div>
        ) : (
          <div className="sheet-body" {...listEvents}>
            {events.map((ev) => <EventCard key={ev.id} event={ev} focused={ev.id === focusedId} onFly={fly} />)}
            <Content className="quiet" file="map/01-note.section.md" />
            {removed.map((r) => <RemovedCard key={r.id} removed={r} focused={r.id === focusedId} onFly={fly} onShare={shareItem} />)}
            {cityGroup}
          </div>
        )}

        <SiteLink className="help-link" to="/">Want to help? Get involved →</SiteLink>
        <MapLegend live={LIVE} hasEvent={hasEvent} />
      </div>

      <CameraDialog camera={camera} onClose={closeCamera} onShowOnMap={showCameraOnMap} onShare={shareCamera} />
      {LIVE && <ReportDialog view={reportView} onClose={() => setReportView(null)} />}
    </section>
  )
}
