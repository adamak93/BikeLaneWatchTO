// "Report a crew": fills in a Bluesky post for the person to finish (and add photos to) in Bluesky.
// Nothing is sent anywhere by this site.
import { useState } from 'react';
import { config } from '../../shared/config.ts';
import { toLocalInput } from '../../shared/core.ts';
import type { LatLng } from '../../shared/types.ts';
import { useApp } from '../../app/appContext.ts';
import { Button, LinkButton } from '../../app/ui/Button.tsx';
import { Dialog } from '../../app/ui/Dialog.tsx';
import { PinPicker } from '../map/PinPicker.tsx';
import {
  BLUESKY_LIMIT,
  buildReport,
  composeUrl,
  graphemes,
  tipMailto,
  WHAT_OPTIONS,
  type ReportFields,
} from './buildReport.ts';
import s from './ReportDialog.module.css';

// "when" stays empty until edited; it then defaults to the time the form was opened.
const blank = (): ReportFields => ({
  what: WHAT_OPTIONS[0],
  where: '',
  heading: '',
  when: '',
  video: '',
  pin: null,
});

export function ReportDialog() {
  const { reportOpenedAt, setReportOpen, notify, mapView } = useApp();
  const open = reportOpenedAt !== null;
  const [edited, setF] = useState(blank);
  const f = { ...edited, when: edited.when || toLocalInput(new Date(reportOpenedAt ?? 0)) };
  const [readout, setReadout] = useState('or tap the map');
  const [flyTo, setFlyTo] = useState<LatLng | null>(null);
  const set = (patch: Partial<ReportFields>) => setF((v) => ({ ...v, ...patch }));
  const text = buildReport(f, config.HASHTAG);
  const view = mapView.current?.() ?? { center: config.MAP_CENTER, zoom: config.MAP_ZOOM };

  const setPin = (pin: LatLng) => {
    set({ pin });
    setReadout(`📍 ${pin[0].toFixed(5)}, ${pin[1].toFixed(5)}`);
  };

  const locate = () => {
    if (!navigator.geolocation) return setReadout('Location not supported');
    setReadout('Locating…');
    navigator.geolocation.getCurrentPosition(
      (p) => {
        const ll: LatLng = [p.coords.latitude, p.coords.longitude];
        setPin(ll);
        setFlyTo(ll);
      },
      () => setReadout('Location unavailable'),
      { enableHighAccuracy: true, timeout: 10000 },
    );
  };

  const post = (e: React.FormEvent) => {
    e.preventDefault();
    if (graphemes(text) > BLUESKY_LIMIT)
      return notify(`Too long for Bluesky (${BLUESKY_LIMIT} characters)`);
    window.open(composeUrl(text), '_blank', 'noopener');
  };

  const close = () => {
    setReportOpen(false);
    setF((v) => ({ ...v, when: '' })); // a fresh time next time it opens
  };

  const copy = () =>
    navigator.clipboard?.writeText(text).then(
      () => notify('Copied'),
      () => notify('Copy failed'),
    );

  return (
    <Dialog open={open} onClose={close} title="Report a crew" wide>
      <form className={s.form} onSubmit={post} autoComplete="off">
        <p className="muted small">
          We'll write the Bluesky post. Add photos or video in Bluesky before posting. It shows as
          confirmed once a trusted source reposts it.
        </p>
        <div className={s.cols}>
          <div className={s.fields}>
            <label>
              What's happening?
              <select value={f.what} onChange={(e) => set({ what: e.target.value })}>
                {WHAT_OPTIONS.map((o) => (
                  <option key={o}>{o}</option>
                ))}
              </select>
            </label>
            <label>
              Where?
              <input
                required
                placeholder="Bloor St W & Islington Ave"
                maxLength={80}
                value={f.where}
                onChange={(e) => set({ where: e.target.value })}
              />
            </label>
            <div className={s.two}>
              <label>
                Heading
                <input
                  placeholder="East (optional)"
                  maxLength={40}
                  value={f.heading}
                  onChange={(e) => set({ heading: e.target.value })}
                />
              </label>
              <label>
                When
                <input
                  type="datetime-local"
                  required
                  value={f.when}
                  onChange={(e) => set({ when: e.target.value })}
                />
              </label>
            </div>
            <label>
              Video link
              <input
                type="url"
                placeholder="https:// (optional)"
                maxLength={120}
                value={f.video}
                onChange={(e) => set({ video: e.target.value })}
              />
            </label>
          </div>
          <div className={s.fields}>
            <div className={s.pin}>
              <PinPicker
                center={view.center}
                zoom={Math.max(view.zoom, 14)}
                value={f.pin}
                onChange={setPin}
                visible={open}
                flyTo={flyTo}
              />
              <div className={s.pinRow}>
                <Button small onClick={locate}>
                  📍 Use my location
                </Button>
                <span className="muted small" aria-live="polite">
                  {readout}
                </span>
              </div>
            </div>
            <textarea
              className={s.preview}
              rows={6}
              readOnly
              aria-label="Post preview"
              value={text}
            />
          </div>
        </div>
        <div className={s.actions}>
          <Button type="submit" variant="crew">
            Post on Bluesky
          </Button>
          <Button onClick={copy}>Copy</Button>
          {config.TIPS_EMAIL && (
            <LinkButton href={tipMailto(config.TIPS_EMAIL, text)}>Email tip</LinkButton>
          )}
        </div>
        <p className="muted small">
          Film from the sidewalk, never inside the work zone, and blur workers' faces where you can.
        </p>
      </form>
    </Dialog>
  );
}
