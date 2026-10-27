// Renders content/*.md (already parsed at build time) as React elements. Never as raw HTML.
import type { Block, Inline } from '../../shared/content.ts';
import s from './info.module.css';

export function RichText({ c }: { c: Inline[] }) {
  return (
    <>
      {c.map((n, i) => {
        switch (n.t) {
          case 'text':
            return n.v;
          case 'strong':
            return (
              <strong key={i}>
                <RichText c={n.c} />
              </strong>
            );
          case 'em':
            return (
              <em key={i}>
                <RichText c={n.c} />
              </em>
            );
          case 'br':
            return <br key={i} />;
          case 'link': {
            const external = n.href.startsWith('https://');
            return (
              <a key={i} href={n.href} {...(external ? { target: '_blank', rel: 'noopener' } : {})}>
                <RichText c={n.c} />
              </a>
            );
          }
        }
      })}
    </>
  );
}

const linkProps = (href: string) =>
  href.startsWith('https://') ? { target: '_blank', rel: 'noopener' } : {};

export function Blocks({ blocks }: { blocks: Block[] }) {
  return (
    <>
      {blocks.map((b, i) => {
        switch (b.t) {
          case 'p':
            return (
              <p key={i}>
                <RichText c={b.c} />
              </p>
            );
          case 'heading':
            return (
              <h3 key={i} className={s.group}>
                <RichText c={b.c} />
              </h3>
            );
          case 'callout':
            return (
              <div key={i} className={`small ${s.callout}`}>
                <Blocks blocks={b.c} />
              </div>
            );
          case 'list': {
            const items = b.items.map((it, j) => (
              <li key={j}>
                <RichText c={it} />
              </li>
            ));
            return b.ordered ? (
              <ol key={i} className={s.plain}>
                {items}
              </ol>
            ) : (
              <ul key={i} className={s.plain}>
                {items}
              </ul>
            );
          }
          case 'contacts':
            return (
              <ul key={i} className={s.contacts}>
                {b.items.map((c, j) => (
                  <li key={j}>
                    <div>
                      <strong>
                        <RichText c={c.name} />
                      </strong>
                      <span>
                        <RichText c={c.description} />
                      </span>
                    </div>
                    <a href={c.link.href} {...linkProps(c.link.href)}>
                      {c.link.label}
                    </a>
                  </li>
                ))}
              </ul>
            );
          case 'timeline':
            return (
              <ol key={i} className={s.timeline}>
                {b.items.map((e, j) => (
                  <li key={j}>
                    <b>{e.date}</b>
                    <p>
                      <RichText c={e.c} />
                    </p>
                  </li>
                ))}
              </ol>
            );
          case 'accordion':
            return (
              <div key={i} className={s.accordion}>
                {b.items.map((item, j) => (
                  <details key={j}>
                    <summary>
                      <RichText c={item.title} />
                    </summary>
                    <Blocks blocks={item.body} />
                  </details>
                ))}
              </div>
            );
        }
      })}
    </>
  );
}
