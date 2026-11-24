/* Rights & info, at /info. */
import { useOutletContext } from 'react-router'
import { Content } from '../components/content/Content'
import type { PageContext } from '../components/layout/AppLayout'
import { CONFIG } from '../constants/config'
import { LIVE } from '../constants/mode'
import type { TrustedSource } from '../types/report'

const TAG = CONFIG.HASHTAG.replace(/^#/, '')

export function InfoPage() {
  const { trustedSources } = useOutletContext<PageContext>()
  return (
    <section className="panel scroll" id="panel-info" role="tabpanel" aria-labelledby="tab-info">
      <div className="wrap info-wrap">
        <Content className="disclaimer small" file="info/01-disclaimer.section.md" />
        <aside className="info-side">
          <Content file="info/02-emergency.emergency.md" />
          <Content file="info/03-legal-help.section.md" />
        </aside>
        <div className="info-main">
          <Content file="info/04-what-to-bring.section.md" />
          <Content file="info/05-rights.accordion.md" />
          <Content file="info/06-removals.timeline.md" />

          {/* How verification works: only while live reports are on. */}
          {LIVE && (
            <div>
              <Content file="info/07-verification.section.md" />
              <p>
                <a className="tag" href={`https://bsky.app/hashtag/${encodeURIComponent(TAG)}`} target="_blank" rel="noopener">
                  #{TAG}
                </a>
              </p>
              <p className="res-group">Trusted sources</p>
              <TrustedSourceList sources={trustedSources} />
            </div>
          )}

          <Content className="small" file="info/08-privacy.section.md" />
          <Content className="foot muted small" file="info/09-footer.section.md" />
        </div>
      </div>
    </section>
  )
}

/** The trusted sources' Bluesky accounts, with their avatars. */
function TrustedSourceList({ sources }: { sources: TrustedSource[] }) {
  return (
    <div className="mod-list">
      {sources.length
        ? sources.map((m) => (
          <a key={m.handle} className="mod" href={`https://bsky.app/profile/${m.handle}`} target="_blank" rel="noopener">
            {m.avatar ? <img src={m.avatar} alt="" /> : <i />}@{m.handle}
          </a>
        ))
        : <span className="muted small">No trusted sources set up yet.</span>}
    </div>
  )
}
