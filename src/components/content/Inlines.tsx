/* Inline text from a content file (**bold**, *italic*, links), as React elements. Text is never parsed as
 * HTML, and only https:, tel:, mailto: and sections of this site become links.
 */
import type { ReactNode } from 'react'
import { SAFE_LINK, type Inline } from '../../lib/markdown'
import { pathFromHash } from '../../utils/paths'
import { SiteLink } from '../layout/SiteLink'

type ContentLinkProps = {
  href: string
  className?: string
  children: ReactNode
}

/**
 * A link from a content file. Sections of this site are written #info/removals (the old form) and go to
 * /info#removals without a reload; https: links open in a new tab; tel: and mailto: are plain links.
 */
export function ContentLink({ href, className, children }: ContentLinkProps) {
  // The parser reports links that break the rules (and the checks fail on them); they're never made links.
  if (!SAFE_LINK.test(href)) return <span className={className}>{children}</span>
  const path = href.startsWith('#') ? pathFromHash(href) : null
  if (path) return <SiteLink to={path} className={className}>{children}</SiteLink>
  const external = href.startsWith('https:')
  return (
    <a href={href} className={className} {...(external ? { target: '_blank', rel: 'noopener' } : {})}>
      {children}
    </a>
  )
}

export function Inlines({ nodes }: { nodes: Inline[] }) {
  return nodes.map((n, i) => {
    switch (n.t) {
      case 'text': return n.v
      case 'strong': return <strong key={i}><Inlines nodes={n.c} /></strong>
      case 'em': return <em key={i}><Inlines nodes={n.c} /></em>
      case 'link': return <ContentLink key={i} href={n.href}><Inlines nodes={n.c} /></ContentLink>
    }
  })
}
