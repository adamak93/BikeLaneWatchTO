/* The cards in the map's list: crew reports, removal work, City work and events.
 * Class names match src/styles/map.css. Each card's data-id ties it to its marker on the map.
 */
import type { ReactNode } from 'react';
import { Button, ButtonLink } from '../../components/ui/Button.tsx';
import { Pill } from '../../components/ui/Pill.tsx';
import { cn } from '../../utils/cn.ts';
import { useApp } from '../../app/AppContext.ts';
import { fmtEventShort } from '../../components/content/events.ts';
import { cityWorkDates, cityWorkLink, cityWorkPill } from '../../utils/cityWork.ts';
import { PILL, statusOf, titleOf } from '../../utils/reports.ts';
import type { CurrentEvent } from '../../app/useEvents.ts';
import { permitLine, WORKS_STATUS, worksLinks, type Work } from '../../utils/works.ts';
import { linkTo, share } from '../../utils/share.ts';
import { fmtDate, relTime, safeUrl } from '../../shared/core.ts';
import type { Permit, Report } from '../../shared/types.ts';

/** One card. `focused`: the card the map last pointed to. */
function Card({ id, className, children }: { id: string; className: string; children: ReactNode }) {
  const { selectedId } = useApp();
  return (
    <article className={cn('card item', className, selectedId === id && 'focused')} data-id={id}>
      {children}
    </article>
  );
}

function CardTop({ pill, title, aside }: { pill: ReactNode; title: string; aside?: string }) {
  return (
    <div className="i-top">
      <div>
        {pill}
        <div className="i-title">{title}</div>
      </div>
      {aside && <span className="small muted">{aside}</span>}
    </div>
  );
}

function MapButton({ id }: { id: string }) {
  const { showOnMap } = useApp();
  return (
    <Button variant="ghost" size="sm" onClick={() => showOnMap(id)}>
      📍 Map
    </Button>
  );
}

function ShareButton({ id, title }: { id: string; title: string }) {
  const { notify } = useApp();
  const onClick = async () => {
    const msg = await share(title, linkTo(`/map/${encodeURIComponent(id)}`));
    if (msg) notify(msg);
  };
  return (
    <Button variant="ghost" size="sm" onClick={onClick}>
      Share
    </Button>
  );
}

/** A link out, in a new tab: a small button, or `plain` small text. */
const OutLink = ({
  href,
  children,
  plain = false,
}: {
  href: string;
  children: ReactNode;
  plain?: boolean;
}) =>
  plain ? (
    <a className="small" href={href} target="_blank" rel="noopener">
      {children}
    </a>
  ) : (
    <ButtonLink variant="ghost" size="sm" href={href} target="_blank" rel="noopener">
      {children}
    </ButtonLink>
  );

/** A crew report from Bluesky. */
export function ReportCard({ r }: { r: Report }) {
  const st = statusOf(r);
  if (st === 'expired') return null;
  const title = titleOf(r);
  const { images, videos, links } = r.media;
  const hasMedia = images.length > 0 || videos.some((v) => v.thumb);
  return (
    <Card id={r.id} className={st}>
      <CardTop
        pill={<Pill kind={PILL[st].kind}>{PILL[st].label}</Pill>}
        title={title}
        aside={relTime(r.when)}
      />
      <div className="i-meta">
        {r.what && (
          <span>
            <b>{r.what}</b>
          </span>
        )}
        {r.heading && (
          <span>
            ➡ <b>{r.heading}</b>
          </span>
        )}
        <span>{fmtDate(r.when)}</span>
        {r.approx ? <span>📍 approx.</span> : !r.coords && <span>📍 not mapped</span>}
      </div>
      {hasMedia && (
        <div className="i-media">
          {images.slice(0, 4).map((i, n) => (
            <a key={n} href={safeUrl(i.full) || r.url} target="_blank" rel="noopener">
              <img src={safeUrl(i.thumb) ?? undefined} alt={i.alt || 'Photo'} loading="lazy" />
            </a>
          ))}
          {videos.map(
            (v, n) =>
              v.thumb && (
                <a
                  key={`v${n}`}
                  className="play"
                  href={safeUrl(v.url) || r.url}
                  target="_blank"
                  rel="noopener"
                >
                  <img src={safeUrl(v.thumb) ?? undefined} alt="Video" loading="lazy" />
                </a>
              ),
          )}
        </div>
      )}
      {links.slice(0, 2).map((l) => (
        <OutLink key={l.uri} href={l.uri} plain>
          🔗 {l.title || l.uri.replace(/^https?:\/\/(www\.)?/, '').slice(0, 50)}
        </OutLink>
      ))}
      {r.notes.map((n, i) => (
        <div key={i} className="i-note">
          <b>@{n.by}:</b> {n.text}
        </div>
      ))}
      <div className="i-by">
        {r.verified
          ? `Verified by ${r.verifiedBy.map((h) => `@${h}`).join(', ')}`
          : `Unverified · posted by @${r.author.handle}`}
      </div>
      <div className="i-actions">
        {r.coords && <MapButton id={r.id} />}
        <ShareButton id={r.id} title={`Bike lane crew: ${title}`} />
        <OutLink href={r.url}>Post ↗</OutLink>
      </div>
    </Card>
  );
}

/** A stretch of removal work: a City permit, a hand-entered notice, or both. */
export function WorksCard({ w }: { w: Work }) {
  const k = WORKS_STATUS[w.status];
  const line = permitLine(w);
  return (
    <Card id={w.id} className={cn('works', w.status)}>
      <CardTop pill={<Pill kind={k.pillKind}>{k.pill}</Pill>} title={w.title} aside={k.when(w)} />
      {w.details && <p className="small">{w.details}</p>}
      {line && <div className="i-by">{line}</div>}
      <div className="i-actions">
        <MapButton id={w.id} />
        <ShareButton id={w.id} title={`🚧 Bike lane removal underway: ${w.title}`} />
        {worksLinks(w).map((l) => (
          <OutLink key={l.href} href={l.href}>
            {l.label} ↗
          </OutLink>
        ))}
      </div>
    </Card>
  );
}

/** Other City work on an at-risk street, in the City's own words. */
export function CityWorkCard({ w }: { w: Permit }) {
  return (
    <Card id={w.id} className="city">
      <CardTop pill={<Pill kind="city">{cityWorkPill(w)}</Pill>} title={w.title} />
      {w.details && <p className="small">{w.details}</p>}
      <div className="i-by">
        City permit: {cityWorkDates(w)}
        {w.contractor && ` · ${w.contractor}`}
      </div>
      <div className="i-actions">
        <MapButton id={w.id} />
        <OutLink href={cityWorkLink(w)}>City map ↗</OutLink>
      </div>
    </Card>
  );
}

/** The City work cards with a heading. Nothing when there's none. */
export function CityWorkSection() {
  const { cityWork } = useApp();
  if (!cityWork.length) return null;
  return (
    <>
      <h3 className="list-head">City work on these streets ({cityWork.length})</h3>
      <p className="small muted list-note">
        From the City's road permits (RoDARS), in the City's own words.
      </p>
      {cityWork.map((w) => (
        <CityWorkCard key={w.id} w={w} />
      ))}
    </>
  );
}

/** An upcoming event (content/events/), with a link to its full card on the landing page. */
export function EventCard({ ev }: { ev: CurrentEvent }) {
  return (
    <Card id={ev.id} className="event">
      <CardTop pill={<Pill kind="event">Event</Pill>} title={ev.title} />
      <div className="i-meta">
        <span>
          <b>{fmtEventShort(ev)}</b>
        </span>
        <span>{ev.place}</span>
      </div>
      <div className="i-actions">
        {ev.coords && <MapButton id={ev.id} />}
        <ButtonLink variant="ghost" size="sm" href={`/#${ev.section}`}>
          Details
        </ButtonLink>
      </div>
    </Card>
  );
}
