/* "Report a crew": builds the Bluesky post from the form, with an optional pin dropped on a small map.
 * Ported from legacy/site/js/report-form.js. Nothing is sent from here: the post opens in Bluesky's own
 * composer (or an email, if TIPS_EMAIL is set), where people add their photos or video.
 */
import { useEffect, useEffectEvent, useState, type ChangeEvent, type FormEvent } from 'react'
import { CONFIG } from '../../constants/config'
import { useToast } from '../../hooks/useToast'
import type { VectorMap } from '../../lib/vector-map'
import type { LatLng } from '../../types/geo'
import { cssVar } from '../../utils/css'
import { buildReportPost, composeUrl, graphemes, POST_LIMIT, tipMailto, type ReportForm } from '../../utils/reportPost'
import { toLocalInput } from '../../utils/time'
import { Content } from '../content/Content'
import { Button, LinkButton } from '../ui/Button'
import { Dialog, DialogHeader } from '../ui/Dialog'
import { useMap } from './mapContext'
import { MapView } from './MapView'

const TAG = CONFIG.HASHTAG.replace(/^#/, '')
const WHAT = ['Crew removing lane', 'Crew/equipment staging', 'Bollards or curbs removed', 'Posted notice of upcoming work']

/** Where the small map starts: the main map's view when the form was opened. */
export interface MapViewport {
  center: LatLng
  zoom: number
}

type ReportDialogProps = {
  /** Open, starting from this view; null when closed. */
  view: MapViewport | null
  onClose: () => void
}

export function ReportDialog({ view, onClose }: ReportDialogProps) {
  return (
    <Dialog id="report-dialog" open={!!view} onClose={onClose}>
      {/* A fresh form (and time) each time it opens. */}
      {view && <ReportView onClose={onClose} center={view.center} zoom={Math.max(view.zoom, 14)} />}
    </Dialog>
  )
}

function ReportView({ onClose, center, zoom }: MapViewport & { onClose: () => void }) {
  const toast = useToast()
  const [form, setForm] = useState<ReportForm>(() => ({ what: WHAT[0], where: '', heading: '', when: toLocalInput(new Date()), video: '' }))
  const [pin, setPin] = useState<LatLng | null>(null)
  const [readout, setReadout] = useState('or tap the map')
  const [pinMap, setPinMap] = useState<VectorMap | null>(null)

  const text = buildReportPost(form, pin, TAG)
  const field = (k: keyof ReportForm) => ({
    value: form[k],
    onChange: (e: ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setForm({ ...form, [k]: e.target.value }),
  })

  const placePin = (ll: LatLng) => {
    setPin(ll)
    setReadout(`📍 ${ll[0].toFixed(5)}, ${ll[1].toFixed(5)}`)
  }

  const useLocation = () => {
    if (!navigator.geolocation) { setReadout('Location not supported'); return }
    setReadout('Locating…')
    navigator.geolocation.getCurrentPosition(
      (p) => {
        const ll: LatLng = [p.coords.latitude, p.coords.longitude]
        placePin(ll)
        pinMap?.flyTo(ll, 17)
      },
      () => setReadout('Location unavailable'),
      { enableHighAccuracy: true, timeout: 10000 },
    )
  }

  const post = (e: FormEvent) => {
    e.preventDefault()
    if (graphemes(text) > POST_LIMIT) { toast(`Too long for Bluesky (${POST_LIMIT} characters)`); return }
    window.open(composeUrl(text), '_blank', 'noopener')
  }

  const copy = () => {
    if (!navigator.clipboard) { toast('Copy failed'); return }
    navigator.clipboard.writeText(text).then(() => toast('Copied'), () => toast('Copy failed'))
  }

  return (
    <form className="form" autoComplete="off" onSubmit={post}>
      <DialogHeader title="Report a crew" onClose={onClose} />
      <Content className="warn small" file="map/before-reporting.md" />
      <p className="muted small">We'll write the Bluesky post. Add photos or video in Bluesky before posting. It shows as verified once a trusted source reposts it.</p>
      <div className="r-cols">
        <div className="r-fields">
          <label>What's happening?
            <select {...field('what')}>{WHAT.map((w) => <option key={w}>{w}</option>)}</select>
          </label>
          <label>Where? <input {...field('where')} required placeholder="Bloor St W & Islington Ave" maxLength={80} /></label>
          <div className="two">
            <label>Heading <input {...field('heading')} placeholder="East (optional)" maxLength={40} /></label>
            <label>When <input {...field('when')} type="datetime-local" required /></label>
          </div>
          <label>Video link <input {...field('video')} type="url" placeholder="https:// (optional)" maxLength={120} /></label>
        </div>
        <div className="r-side">
          <div className="pin">
            <MapView id="pin-map" center={center} zoom={zoom} label="Tap to place the report location" onMapChange={setPinMap}>
              <PinLayer pin={pin} onPick={placePin} />
            </MapView>
            <div className="pin-row">
              <Button size="sm" onClick={useLocation}>📍 Use my location</Button>
              <span className="muted small">{readout}</span>
            </div>
          </div>
          <textarea rows={6} readOnly aria-label="Post preview" value={text} />
        </div>
      </div>
      <div className="d-actions">
        <Button type="submit" variant="crew">Post on Bluesky</Button>
        <Button onClick={copy}>Copy</Button>
        {CONFIG.TIPS_EMAIL && <LinkButton href={tipMailto(CONFIG.TIPS_EMAIL, text)}>Email tip</LinkButton>}
      </div>
      <p className="muted small">Film from the sidewalk, never inside the work zone, and blur workers' faces where you can.</p>
    </form>
  )
}

/** The report's pin on the small map; tapping the map moves it there. */
function PinLayer({ pin, onPick }: { pin: LatLng | null; onPick: (ll: LatLng) => void }) {
  const map = useMap()
  const pick = useEffectEvent(onPick)
  useEffect(() => map.on('click', (e) => pick(e.latlng)), [map])
  useEffect(() => {
    if (!pin) return
    map.marker('pin', pin, { shape: 'pin', fill: cssVar('--crew'), title: 'Report location' })
    return () => map.clearLayer('pin')
  }, [map, pin])
  return null
}
