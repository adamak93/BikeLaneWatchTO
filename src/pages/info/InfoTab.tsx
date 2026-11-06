import { useApp } from '../../app/AppContext.ts';
import { TAG } from '../../config.ts';
import { Content } from '../../components/content/Content.tsx';
import { TrustedSources } from './TrustedSources.tsx';

/** Rights & info. All the words are in content/info/. */
export function InfoTab({ active }: { active: boolean }) {
  const { live } = useApp();
  return (
    <section
      className="panel scroll"
      id="panel-info"
      role="tabpanel"
      aria-labelledby="tab-info"
      hidden={!active}
    >
      <div className="wrap info-wrap">
        <Content file="info/disclaimer.md" className="disclaimer small" />
        <aside className="info-side">
          <Content file="info/emergency.md" />
          <Content file="info/legal-help.md" />
        </aside>
        <div className="info-main">
          <Content file="info/what-to-bring.md" />
          <Content file="info/rights.md" />
          <Content file="info/removals.md" />
          {live && (
            // How crew reports are verified: only makes sense while there are crew reports.
            <div>
              <Content file="info/verification.md" />
              <p>
                <a
                  className="tag"
                  href={`https://bsky.app/hashtag/${encodeURIComponent(TAG)}`}
                  target="_blank"
                  rel="noopener"
                >
                  #{TAG}
                </a>
              </p>
              <p className="res-group">Trusted sources</p>
              <TrustedSources />
            </div>
          )}
          <Content file="info/privacy.md" className="small" />
          <Content file="info/footer.md" className="foot muted small" />
        </div>
      </div>
    </section>
  );
}
