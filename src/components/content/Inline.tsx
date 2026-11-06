import type { AnchorHTMLAttributes } from 'react';
import { pathFromHash } from '../../utils/paths.ts';
import type { Inline as InlineNode } from './parse.ts';

/**
 * href and target for a link from a content file. Content files link to sections as #info/removals;
 * the page itself uses paths like /info#removals. Outside links open in a new tab.
 */
export function linkProps(href: string): AnchorHTMLAttributes<HTMLAnchorElement> {
  const to = (href.startsWith('#') && pathFromHash(href)) || href;
  return /^https:/.test(href) ? { href: to, target: '_blank', rel: 'noopener' } : { href: to };
}

/** **bold**, *italic* and links. */
export function Inline({ nodes }: { nodes: InlineNode[] }) {
  return nodes.map((n, i) => {
    switch (n.t) {
      case 'text':
        return n.v;
      case 'strong':
        return (
          <strong key={i}>
            <Inline nodes={n.c} />
          </strong>
        );
      case 'em':
        return (
          <em key={i}>
            <Inline nodes={n.c} />
          </em>
        );
      case 'link':
        return (
          <a key={i} {...linkProps(n.href)}>
            <Inline nodes={n.c} />
          </a>
        );
    }
  });
}
