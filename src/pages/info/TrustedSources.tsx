import { useApp } from '../../app/AppContext.ts';
import { safeUrl } from '../../shared/core.ts';

/** The Bluesky accounts that can verify reports (CONFIG.TRUSTED_SOURCES), with their avatars. */
export function TrustedSources() {
  const { trustedSources } = useApp();
  if (!trustedSources.length)
    return <span className="muted small">No trusted sources set up yet.</span>;
  return (
    <div className="mod-list">
      {trustedSources.map((m) => {
        const avatar = safeUrl(m.avatar);
        return (
          <a
            key={m.handle}
            className="mod"
            href={`https://bsky.app/profile/${encodeURIComponent(m.handle)}`}
            target="_blank"
            rel="noopener"
          >
            {avatar ? <img src={avatar} alt="" /> : <i />}@{m.handle}
          </a>
        );
      })}
    </div>
  );
}
