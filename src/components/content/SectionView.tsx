/* One content file in one of its layouts (see lib/markdown/layouts.ts). Ported from render() in
 * legacy/site/js/content/markdown.js, with the same elements and classes.
 */
import { DATE, type Section } from '../../lib/markdown'
import type { Layout } from '../../lib/markdown'
import { fmtUpdated } from '../../utils/time'
import { Blocks } from './Blocks'
import { ContentLink, Inlines } from './Inlines'

type SectionViewProps = {
  section: Section
  layout?: Exclude<Layout, 'event'>
  /** A photo at the top of the first page: load it straight away. */
  eager?: boolean
}

export function SectionView({ section: s, layout = 'section', eager = false }: SectionViewProps) {
  switch (layout) {
    case 'photo': return <Photo section={s} eager={eager} />
    case 'hero':
      return (
        <>
          {s.meta.eyebrow && <p className="eyebrow">{s.meta.eyebrow}</p>}
          <h1 id={s.id || undefined}>{s.title}</h1>
          <Blocks blocks={s.blocks} buttons />
        </>
      )
    case 'emergency': return <Emergency section={s} />
    case 'boxed':
      return (
        <>
          <Heading section={s} />
          <div className="box"><Blocks blocks={s.blocks} /></div>
          <Reviewed section={s} />
        </>
      )
    default:
      return (
        <>
          <Heading section={s} />
          <Blocks blocks={s.blocks} />
          <Reviewed section={s} />
        </>
      )
  }
}

function Heading({ section: s }: { section: Section }) {
  return s.title ? <h2 id={s.id || undefined}>{s.title}</h2> : null
}

function Reviewed({ section: s }: { section: Section }) {
  return s.updated && DATE.test(s.updated) ? <p className="reviewed">Last reviewed {fmtUpdated(s.updated)}</p> : null
}

function Photo({ section: s, eager }: { section: Section; eager: boolean }) {
  const m = s.meta
  return (
    <>
      <img
        className="photo"
        src={m.image}
        {...(m.imageSmall ? { srcSet: `${m.imageSmall} 1024w, ${m.image} 2048w`, sizes: '(min-width: 1200px) 1120px, 100vw' } : {})}
        alt={m.alt || ''}
        decoding="async"
        {...(eager ? { fetchPriority: 'high' as const } : { loading: 'lazy' as const })}
      />
      {m.credit && <p className="photo-credit">Photo: {m.credit}</p>}
    </>
  )
}

/** "Write this on your arm": the number in a box, then from the first ### on, what to say. */
function Emergency({ section: s }: { section: Section }) {
  const split = s.blocks.findIndex((b) => b.t === 'heading')
  const [top, rest] = split < 0 ? [s.blocks, []] : [s.blocks.slice(0, split), s.blocks.slice(split)]
  const say = rest[0]?.t === 'heading' ? rest[0] : null
  return (
    <>
      <div className="arm">
        <p className="eyebrow">{s.meta.eyebrow || ''}</p>
        <ContentLink href={s.meta.phone || ''} className="arm-num">{s.meta.number || ''}</ContentLink>
        <div className="small"><Blocks blocks={top} /></div>
      </div>
      {say && (
        <div className="say">
          <p className="eyebrow"><Inlines nodes={say.c} /></p>
          <Blocks blocks={rest.slice(1)} />
        </div>
      )}
    </>
  )
}
