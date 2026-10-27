// Rights & info. The words come from content/info/*.md (editable without code, see CONTENT.md);
// the layout and the live parts (hashtag, trusted sources) are here.
import { useEffect } from 'react';
import content from 'virtual:content';
import { config } from '../../shared/config.ts';
import { fmtDay } from '../../shared/core.ts';
import type { InfoSection } from '../../shared/content.ts';
import type { TrustedSource } from '../../shared/types.ts';
import { Blocks } from './RichText.tsx';
import s from './info.module.css';

const info = content.info;

function Section({
  section,
  children,
}: {
  section: InfoSection | undefined;
  children?: React.ReactNode;
}) {
  if (!section) return null;
  return (
    <section aria-labelledby={section.title ? section.id : undefined}>
      {section.title && <h2 id={section.id}>{section.title}</h2>}
      <Blocks blocks={section.blocks} />
      {children}
      {section.updated && (
        <p className={`small muted ${s.reviewed}`}>Last reviewed {fmtDay(section.updated)}</p>
      )}
    </section>
  );
}

/** "Write this on your arm": the text before the ### heading; the "say this" box after it. */
function Emergency({ section }: { section: InfoSection | undefined }) {
  if (!section) return null;
  const split = section.blocks.findIndex((b) => b.t === 'heading');
  const arm = split < 0 ? section.blocks : section.blocks.slice(0, split);
  const sayHeading = split < 0 ? null : section.blocks[split];
  const say = split < 0 ? [] : section.blocks.slice(split + 1);
  return (
    <div id={section.id}>
      <div className={s.arm}>
        <p className="eyebrow">{section.meta.eyebrow}</p>
        <a className={s.armNum} href={section.meta.phone}>
          {section.meta.number}
        </a>
        <div className="small">
          <Blocks blocks={arm} />
        </div>
      </div>
      {sayHeading?.t === 'heading' && (
        <div className={s.say}>
          <p className="eyebrow">{sayHeading.c.map((n) => (n.t === 'text' ? n.v : '')).join('')}</p>
          <Blocks blocks={say} />
        </div>
      )}
    </div>
  );
}

function TrustedSources({ list }: { list: TrustedSource[] }) {
  if (!list.length) return <span className="muted small">No trusted sources set up yet.</span>;
  return (
    <div className={s.mods}>
      {list.map((m) => (
        <a
          key={m.handle}
          className={s.mod}
          href={`https://bsky.app/profile/${encodeURIComponent(m.handle)}`}
          target="_blank"
          rel="noopener"
        >
          {m.avatar ? <img src={m.avatar} alt="" /> : <i />}@{m.handle}
        </a>
      ))}
    </div>
  );
}

export function InfoTab({
  trustedSources,
  sectionId,
}: {
  trustedSources: TrustedSource[];
  sectionId: string | null;
}) {
  // #info/<id> scrolls to that section.
  useEffect(() => {
    if (!sectionId) return;
    requestAnimationFrame(() =>
      document.getElementById(sectionId)?.scrollIntoView({ block: 'start' }),
    );
  }, [sectionId]);

  return (
    <div className={s.scroll}>
      <div className={s.wrap}>
        {info.disclaimer && (
          <div className={`small ${s.disclaimer}`}>
            <Blocks blocks={info.disclaimer.blocks} />
          </div>
        )}
        <aside className={s.side}>
          <Emergency section={info.emergency} />
          <Section section={info['legal-help']} />
        </aside>
        <div className={s.main}>
          <Section section={info['get-involved']} />
          <Section section={info.rights} />
          <Section section={info.removals} />
          <Section section={info.verification}>
            <p className="small">
              Hashtag:{' '}
              <a
                className={s.tag}
                href={`https://bsky.app/hashtag/${encodeURIComponent(config.HASHTAG)}`}
                target="_blank"
                rel="noopener"
              >
                #{config.HASHTAG}
              </a>
            </p>
            <p className={s.group}>Trusted sources</p>
            <TrustedSources list={trustedSources} />
          </Section>
          <Section section={info.privacy} />
          {info.footer && (
            <div className={`small muted ${s.foot}`}>
              <Blocks blocks={info.footer.blocks} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
