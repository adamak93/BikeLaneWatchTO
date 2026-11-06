import type { Block } from './parse.ts';
import { Inline, linkProps } from './Inline.tsx';
import { ButtonLink } from '../ui/Button.tsx';

/** A plain list where every item is just a link: shown as a row of buttons in the hero layout. */
const isButtonRow = (b: Block) =>
  b.t === 'list' && b.items.every((it) => it.length === 1 && it[0]!.t === 'link');

/** Paragraphs, headings, lists, timelines, contact lists, warnings and accordions. Class names match src/styles/content.css. */
export function Blocks({ blocks, buttons = false }: { blocks: Block[]; buttons?: boolean }) {
  return blocks.map((b, i) => {
    switch (b.t) {
      case 'p':
        return (
          <p key={i}>
            <Inline nodes={b.c} />
          </p>
        );
      case 'heading':
        return (
          <h3 key={i} className="res-group">
            <Inline nodes={b.c} />
          </h3>
        );
      case 'callout':
        return (
          <div key={i} className="warn small">
            <Blocks blocks={b.c} />
          </div>
        );
      case 'contacts':
        return (
          <ul key={i} className="res">
            {b.items.map((it, j) => (
              <li key={j}>
                <div>
                  <strong>
                    <Inline nodes={it.name} />
                  </strong>
                  {it.description.length > 0 && (
                    <span>
                      <Inline nodes={it.description} />
                    </span>
                  )}
                </div>
                <a {...linkProps(it.link.href)}>{it.link.label}</a>
              </li>
            ))}
          </ul>
        );
      case 'timeline':
        return (
          <ol key={i} className="timeline">
            {b.items.map((it, j) => (
              <li key={j}>
                <b>{it.date}</b>
                <p>
                  <Inline nodes={it.c} />
                </p>
              </li>
            ))}
          </ol>
        );
      case 'list': {
        if (buttons && isButtonRow(b)) {
          return (
            <div key={i} className="cta">
              {b.items.map((item, j) => {
                const link = item[0]!;
                if (link.t !== 'link') return null;
                return (
                  <ButtonLink key={j} variant={j ? 'ghost' : 'lane'} {...linkProps(link.href)}>
                    <Inline nodes={link.c} />
                  </ButtonLink>
                );
              })}
            </div>
          );
        }
        const List = b.ordered ? 'ol' : 'ul';
        return (
          <List key={i} className="plain">
            {b.items.map((it, j) => (
              <li key={j}>
                <Inline nodes={it} />
              </li>
            ))}
          </List>
        );
      }
      case 'accordion':
        return (
          <div key={i} className="acc">
            {b.items.map((it, j) => (
              <details key={j}>
                <summary>
                  <Inline nodes={it.title} />
                </summary>
                <Blocks blocks={it.body} />
              </details>
            ))}
          </div>
        );
    }
  });
}
