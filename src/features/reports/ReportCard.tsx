// A crew report from Bluesky: where, which way, when, photos, and who confirmed it (if anyone).
import { fmtDate, relTime, safeUrl } from '../../shared/core.ts';
import { titleOf } from '../../shared/titles.ts';
import type { ReportItem } from '../../app/appContext.ts';
import { Button, LinkButton } from '../../app/ui/Button.tsx';
import { ReportPill } from '../../app/ui/Pill.tsx';
import s from './reports.module.css';

export function ReportCard({
  item,
  now,
  focused,
  onMap,
  onShare,
}: {
  item: ReportItem;
  now: number;
  focused: boolean;
  onMap: () => void;
  onShare: () => void;
}) {
  const { report: r, status } = item;
  const when = new Date(r.when);
  const images = r.media.images.slice(0, 4);
  const videos = r.media.videos.filter((v) => v.thumb);
  return (
    <article
      className={`${s.card} ${s.item} ${s[`r-${status}`] ?? ''} ${focused ? s.focused : ''}`}
      data-id={r.id}
    >
      <div className={s.top}>
        <div>
          <ReportPill status={status} />
          <div className={s.title}>{titleOf(r)}</div>
        </div>
        <span className="small muted">{relTime(when, now)}</span>
      </div>
      <div className={s.meta}>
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
        <span>{fmtDate(when)}</span>
        {r.approx ? <span>📍 approx.</span> : !r.coords ? <span>📍 not mapped</span> : null}
      </div>
      {(images.length > 0 || videos.length > 0) && (
        <div className={s.media}>
          {images.map((i, n) => (
            <a key={n} href={safeUrl(i.full) ?? r.url} target="_blank" rel="noopener">
              <img src={i.thumb} alt={i.alt || 'Photo'} loading="lazy" />
            </a>
          ))}
          {videos.map((v, n) => (
            <a key={`v${n}`} className={s.play} href={v.url} target="_blank" rel="noopener">
              <img src={v.thumb} alt="Video" loading="lazy" />
            </a>
          ))}
        </div>
      )}
      {r.media.links.slice(0, 2).map((l) => (
        <a key={l.uri} className="small" href={l.uri} target="_blank" rel="noopener">
          🔗 {l.title || l.uri.replace(/^https?:\/\/(www\.)?/, '').slice(0, 50)}
        </a>
      ))}
      {r.notes.map((n, i) => (
        <div key={i} className={s.note}>
          <b>@{n.by}:</b> {n.text}
        </div>
      ))}
      <div className={s.by}>
        {r.verifiedBy.length
          ? `Confirmed by ${r.verifiedBy.map((h) => `@${h}`).join(', ')}`
          : `Unverified · posted by @${r.author.handle}`}
      </div>
      <div className={s.actions}>
        {r.coords && (
          <Button small onClick={onMap}>
            📍 Map
          </Button>
        )}
        <Button small onClick={onShare}>
          Share
        </Button>
        <LinkButton small href={r.url}>
          Post ↗
        </LinkButton>
      </div>
    </article>
  );
}
