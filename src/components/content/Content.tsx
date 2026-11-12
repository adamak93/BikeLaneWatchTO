/* A section of text from src/content/, placed on a page: <Content file="info/rights.md" />.
 * Replaces the old data-content placeholders in index.html. Empty while it loads (a few ms: the files
 * are bundled), and a short note if it can't.
 */
import { useEffect, useRef } from 'react'
import { useContent } from '../../hooks/useContent'
import { useScrollToHash } from '../../hooks/useScrollToHash'
import { checkLayout, type Layout } from '../../lib/markdown'
import { SectionView } from './SectionView'

type ContentProps = {
  /** The file under src/content/, like "involved/hero.md". */
  file: string
  /** How to show it. Default: a plain section. */
  layout?: Exclude<Layout, 'event'>
  className?: string
  /** A photo at the top of the first page: load it straight away. */
  eager?: boolean
}

export function Content({ file, layout = 'section', className, eager }: ContentProps) {
  const result = useContent(file)
  const ref = useRef<HTMLDivElement>(null)
  const ready = !!result && !(result instanceof Error)
  useScrollToHash(ref, ready)

  // While developing, the layout's own rules too (the checks enforce them before deploying).
  useEffect(() => {
    if (!import.meta.env.DEV || !result || result instanceof Error) return
    const problems = checkLayout(result.section, layout)
    if (problems.length) console.warn(`Content problems:\n${problems.join('\n')}`)
  }, [result, layout])

  return (
    <div className={className} ref={ref}>
      {result instanceof Error
        ? <p className="muted small">This section couldn't load. Try refreshing the page.</p>
        : result && <SectionView section={result.section} layout={layout} eager={eager} />}
    </div>
  )
}
