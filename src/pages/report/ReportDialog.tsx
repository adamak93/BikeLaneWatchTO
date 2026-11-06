/* "Report a crew": builds the Bluesky post from the form, with an optional pin dropped on a small map.
 * Nothing is sent from here: the post opens in Bluesky's own composer (or an email, if TIPS_EMAIL is set).
 */
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { useApp } from '../../app/AppContext.ts';
import { CONFIG, TAG } from '../../config.ts';
import { Content } from '../../components/content/Content.tsx';
import { Button, ButtonLink } from '../../components/ui/Button.tsx';
import { toLocalInput } from '../../shared/core.ts';
import type { LatLng } from '../../shared/types.ts';
import {
  BLUESKY_LIMIT,
  buildReport,
  composeUrl,
  graphemes,
  tipMailto,
  WHAT_OPTIONS,
  type ReportForm,
} from './buildReport.ts';
import { PinPicker } from './PinPicker.tsx';

const blank = (): ReportForm => ({
  what: WHAT_OPTIONS[0]!,
  where: '',
  heading: '',
  when: toLocalInput(new Date()),
  video: '',
  pin: null,
});

export function ReportDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { map, notify } = useApp();
  const dialog = useRef<HTMLDialogElement>(null);
  const [form, setForm] = useState<ReportForm>(blank);
  const text = buildReport(form, TAG);

  // A native <dialog>: focus stays inside, Esc closes it, and the page behind can't be scrolled.
  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (open && !d.open) {
      setForm((f) => ({ ...f, when: toLocalInput(new Date()) })); // "When" starts at now, each time
      d.showModal();
    } else if (!open && d.open) d.close();
  }, [open]);

  const set = (k: keyof ReportForm) => (e: { target: { value: string } }) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));
  const setPin = useCallback((pin: LatLng) => setForm((f) => ({ ...f, pin })), []);
  const start = useCallback(
    () =>
      map
        ? { center: map.map.getCenter(), zoom: map.map.getZoom() }
        : { center: CONFIG.MAP_CENTER, zoom: CONFIG.MAP_ZOOM },
    [map],
  );

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (graphemes(text) > BLUESKY_LIMIT) {
      notify(`Too long for Bluesky (${BLUESKY_LIMIT} characters)`);
      return;
    }
    window.open(composeUrl(text), '_blank', 'noopener');
  };
  const copy = () => {
    navigator.clipboard?.writeText(text).then(
      () => notify('Copied'),
      () => notify('Copy failed'),
    );
  };

  return (
    <dialog
      id="report-dialog"
      className="sheet-dialog"
      ref={dialog}
      onClose={onClose}
      onClick={(e) => e.target === dialog.current && onClose()} // a tap on the backdrop
    >
      <form className="form" autoComplete="off" onSubmit={submit}>
        <div className="d-head">
          <h3>Report a crew</h3>
          <button type="button" className="icon-btn" aria-label="Close" onClick={onClose}>
            ✕
          </button>
        </div>
        <Content file="map/before-reporting.md" className="warn small" />
        <p className="muted small">
          We'll write the Bluesky post. Add photos or video in Bluesky before posting. It shows as
          verified once a trusted source reposts it.
        </p>
        <div className="r-cols">
          <div className="r-fields">
            <label>
              What's happening?
              <select value={form.what} onChange={set('what')}>
                {WHAT_OPTIONS.map((o) => (
                  <option key={o}>{o}</option>
                ))}
              </select>
            </label>
            <label>
              Where?{' '}
              <input
                required
                placeholder="Bloor St W & Islington Ave"
                maxLength={80}
                value={form.where}
                onChange={set('where')}
              />
            </label>
            <div className="two">
              <label>
                Heading{' '}
                <input
                  placeholder="East (optional)"
                  maxLength={40}
                  value={form.heading}
                  onChange={set('heading')}
                />
              </label>
              <label>
                When{' '}
                <input type="datetime-local" required value={form.when} onChange={set('when')} />
              </label>
            </div>
            <label>
              Video link{' '}
              <input
                type="url"
                placeholder="https:// (optional)"
                maxLength={120}
                value={form.video}
                onChange={set('video')}
              />
            </label>
          </div>
          <div className="r-side">
            <PinPicker open={open} start={start} pin={form.pin} onPin={setPin} />
            <textarea rows={6} readOnly aria-label="Post preview" value={text} />
          </div>
        </div>
        <div className="d-actions">
          <Button type="submit" variant="crew">
            Post on Bluesky
          </Button>
          <Button type="button" variant="ghost" onClick={copy}>
            Copy
          </Button>
          {CONFIG.TIPS_EMAIL && (
            <ButtonLink variant="ghost" href={tipMailto(CONFIG.TIPS_EMAIL, text)}>
              Email tip
            </ButtonLink>
          )}
        </div>
        <p className="muted small">
          Film from the sidewalk, never inside the work zone, and blur workers' faces where you can.
        </p>
      </form>
    </dialog>
  );
}
