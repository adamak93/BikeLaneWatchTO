/* A content file's blocks: paragraphs, headings, callouts, lists, timelines, contact lists, accordions.
 * Ported from renderBlocks() in legacy/site/js/content/markdown.js; same elements and classes, so the
 * old CSS applies unchanged.
 */
import type { Block } from '../../lib/markdown'
import { ContentLink, Inlines } from './Inlines'

/** A plain list where every item is just a link: shown as a row of buttons in the hero layout. */
const isButtonRow = (b: Block): b is Extract<Block, { t: 'list' }> =>
  b.t === 'list' && b.items.every((it) => it.length === 1 && it[0].t === 'link')

type BlocksProps = {
  blocks: Block[]
  /** Lists of links become a row of buttons (the hero layout). */
  buttons?: boolean
}

export function Blocks({ blocks, buttons = false }: BlocksProps) {
  return blocks.map((b, i) => <BlockView key={i} block={b} buttons={buttons} />)
}

function BlockView({ block: b, buttons }: { block: Block; buttons: boolean }) {
  switch (b.t) {
    case 'p':
      return <p><Inlines nodes={b.c} /></p>
    case 'heading':
      return <h3 className="res-group"><Inlines nodes={b.c} /></h3>
    case 'callout':
      return <div className="warn small"><Blocks blocks={b.c} /></div>
    case 'contacts':
      return (
        <ul className="res">
          {b.items.map((it, i) => (
            <li key={i}>
              <div>
                <strong><Inlines nodes={it.name} /></strong>
                {it.description.length > 0 && <span><Inlines nodes={it.description} /></span>}
              </div>
              <ContentLink href={it.link.href}>{it.link.label}</ContentLink>
            </li>
          ))}
        </ul>
      )
    case 'timeline':
      return (
        <ol className="timeline">
          {b.items.map((it, i) => (
            <li key={i}><b>{it.date}</b><p><Inlines nodes={it.c} /></p></li>
          ))}
        </ol>
      )
    case 'list': {
      if (buttons && isButtonRow(b)) {
        return (
          <div className="cta">
            {b.items.map(([l], i) => l.t === 'link' && (
              <ContentLink key={i} href={l.href} className={`btn ${i ? 'btn-ghost' : 'btn-lane'}`}><Inlines nodes={l.c} /></ContentLink>
            ))}
          </div>
        )
      }
      const List = b.ordered ? 'ol' : 'ul'
      return <List className="plain">{b.items.map((it, i) => <li key={i}><Inlines nodes={it} /></li>)}</List>
    }
    case 'accordion':
      return (
        <div className="acc">
          {b.items.map((it, i) => (
            <details key={i}><summary><Inlines nodes={it.title} /></summary><Blocks blocks={it.body} /></details>
          ))}
        </div>
      )
  }
}
