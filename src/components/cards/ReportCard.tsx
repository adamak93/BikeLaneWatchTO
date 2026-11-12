/* A crew report from Bluesky. Ported from reportCard() in site/js/map/reports.js. */
import type { Report } from '../../types/report'
import { fmtDate, relTime } from '../../utils/time'
import { safeUrl } from '../../utils/url'
import { STATUS_LABEL, titleOf, type ListedStatus } from '../../utils/reports'
import { Button, LinkButton } from '../ui/Button'
import { ItemCard } from '../ui/ItemCard'
import { Pill, type PillVariant } from '../ui/Pill'

const PILL: Record<ListedStatus, PillVariant> = { active: 'verified', upcoming: 'upcoming', pending: 'pending', cleared: 'cleared' }

type ReportCardProps = {
  report: Report
  /** From statusOf(). Expired reports aren't listed. */
  status: ListedStatus
  focused?: boolean
  onFly: (id: string) => void
  onShare: (id: string) => void
}

export function ReportCard({ report: r, status, focused, onFly, onShare }: ReportCardProps) {
  const variant = PILL[status]
  const label = STATUS_LABEL[status]
  const { images, videos, links } = r.media
  const hasMedia = images.length > 0 || videos.some((v) => v.thumb)

  return (
    <ItemCard
      id={r.id}
      className={status}
      focused={focused}
      pill={<Pill variant={variant}>{label}</Pill>}
      title={titleOf(r)}
      aside={relTime(r.when)}
      actions={
        <>
          {r.coords && <Button size="sm" onClick={() => onFly(r.id)}>📍 Map</Button>}
          <Button size="sm" onClick={() => onShare(r.id)}>Share</Button>
          <LinkButton size="sm" href={r.url} external>Post ↗</LinkButton>
        </>
      }
    >
      <div className="i-meta">
        {r.what && <span><b>{r.what}</b></span>}
        {r.heading && <span>➡ <b>{r.heading}</b></span>}
        <span>{fmtDate(r.when)}</span>
        {r.approx ? <span>📍 approx.</span> : !r.coords && <span>📍 not mapped</span>}
      </div>

      {hasMedia && (
        <div className="i-media">
          {images.slice(0, 4).map((img) => (
            <a key={img.thumb} href={safeUrl(img.full) || r.url} target="_blank" rel="noopener">
              <img src={img.thumb} alt={img.alt || 'Photo'} loading="lazy" />
            </a>
          ))}
          {videos.filter((v) => v.thumb).map((v) => (
            <a key={v.thumb} className="play" href={v.url} target="_blank" rel="noopener">
              <img src={v.thumb} alt="Video" loading="lazy" />
            </a>
          ))}
        </div>
      )}

      {links.slice(0, 2).map((l) => (
        <a key={l.uri} className="small" href={l.uri} target="_blank" rel="noopener">
          🔗 {l.title || l.uri.replace(/^https?:\/\/(www\.)?/, '').slice(0, 50)}
        </a>
      ))}

      {r.notes.map((n, i) => (
        <div key={i} className="i-note"><b>@{n.by}:</b> {n.text}</div>
      ))}

      <div className="i-by">
        {r.verified
          ? `Verified by ${r.verifiedBy.map((h) => `@${h}`).join(', ')}`
          : `Unverified · posted by @${r.author.handle}`}
      </div>
    </ItemCard>
  )
}
