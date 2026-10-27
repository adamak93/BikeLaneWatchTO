// Combining removal work from different sources into one entry per stretch of street.
import type { Work } from './types.ts';

const norm = (x: string | null | undefined) =>
  String(x ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');

/** Same street and the same two cross streets, in either order. */
export function sameStretch(
  a: Pick<Work, 'street' | 'from' | 'to'>,
  b: Pick<Work, 'street' | 'from' | 'to'>,
): boolean {
  const ends = (w: typeof a) => [norm(w.from), norm(w.to)].sort().join('|');
  return norm(a.street) === norm(b.street) && ends(a) === ends(b);
}

/**
 * City permits + hand-entered works → one entry per stretch. A hand-entered stretch that matches
 * a permit keeps the permit's shape and adds its own details, title and source; both sources stay
 * listed, so visitors see who says what.
 */
export function mergeWorks(permits: Work[], manual: Work[]): Work[] {
  const used = new Set<Work>();
  const merged = permits.map((p) => {
    const m = manual.find((w) => !used.has(w) && sameStretch(w, p));
    if (!m) return p;
    used.add(m);
    return {
      ...p,
      title: m.title || p.title,
      details: m.details || p.details,
      sources: [...m.sources, ...p.sources],
    };
  });
  return [...merged, ...manual.filter((w) => !used.has(w))];
}
