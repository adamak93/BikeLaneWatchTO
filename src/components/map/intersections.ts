/* Offline intersection geocoding: finds where streets cross in the basemap, with no network request.
 *
 *   await findIntersection('Bloor St W', 'Spadina');          // → [lat, lng] or null
 *   await streetBetween('Bloor St W', 'Spadina', 'Bathurst'); // → the stretch of road as [lat, lng][]
 *
 * Needs no DOM, so the tests run it under Node against the real basemap files.
 */
import type { LatLng } from '../../shared/types.ts';
import { project, store, unproject, type StreetLine } from './basemap.ts';
import { closestOnSeg, segIntersect, type Pt } from './geometry.ts';

const ABBR: Record<string, string> = {
  street: 'st', avenue: 'ave', av: 'ave', road: 'rd', boulevard: 'blvd', drive: 'dr', crescent: 'cres',
  place: 'pl', court: 'crt', ct: 'crt', parkway: 'pkwy', lane: 'ln', square: 'sq', gardens: 'gdns',
  terrace: 'terr', circle: 'circ', highway: 'hwy', trail: 'trl', west: 'w', east: 'e', north: 'n', south: 's',
}; // prettier-ignore
const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/[.,'’]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .map((w) => ABBR[w] || w)
    .join(' ');
function streetsNamed(q: string) {
  if (!store.index) {
    store.index = new Map();
    for (const ln of store.lines) {
      const k = norm(ln.name);
      const a = store.index.get(k);
      if (a) a.push(ln);
      else store.index.set(k, [ln]);
    }
  }
  const key = norm(q);
  if (!key) return [];
  const out = [...(store.index.get(key) || [])]; // exact name first, then e.g. "Spadina" → Spadina Ave, Spadina Rd
  for (const [k, lines] of store.index) if (k.startsWith(`${key} `)) out.push(...lines);
  return out;
}

/** Where two streets cross, found in the basemap without any network request. Null if they don't. */
export async function findIntersection(a: string, b: string): Promise<LatLng | null> {
  await store.ready?.catch(() => {});
  await store.streets?.catch(() => {});
  const A = streetsNamed(a);
  const B = streetsNamed(b);
  if (!A.length || !B.length) return null;
  let best: Pt | null = null;
  let bestD = 15; // fallback: nearest approach within 60 m
  for (const la of A) {
    for (const lb of B) {
      if (
        la.bbox[0] > lb.bbox[2] + 15 ||
        lb.bbox[0] > la.bbox[2] + 15 ||
        la.bbox[1] > lb.bbox[3] + 15 ||
        lb.bbox[1] > la.bbox[3] + 15
      )
        continue;
      const p = la.pts;
      const q = lb.pts;
      for (let i = 2; i < p.length; i += 2) {
        for (let j = 2; j < q.length; j += 2) {
          const hit = segIntersect(
            p[i - 2]!,
            p[i - 1]!,
            p[i]!,
            p[i + 1]!,
            q[j - 2]!,
            q[j - 1]!,
            q[j]!,
            q[j + 1]!,
          );
          if (hit) return unproject(hit[0], hit[1]);
          // T-junctions: one street ends at (or just short of) the other after simplification
          const probes: number[][] = [
            [p[i]!, p[i + 1]!, q[j - 2]!, q[j - 1]!, q[j]!, q[j + 1]!],
            [q[j]!, q[j + 1]!, p[i - 2]!, p[i - 1]!, p[i]!, p[i + 1]!],
          ];
          if (i === 2) probes.push([p[0]!, p[1]!, q[j - 2]!, q[j - 1]!, q[j]!, q[j + 1]!]); // first vertices too
          if (j === 2) probes.push([q[0]!, q[1]!, p[i - 2]!, p[i - 1]!, p[i]!, p[i + 1]!]);
          for (const [px, py, ax, ay, bx, by] of probes as [
            number,
            number,
            number,
            number,
            number,
            number,
          ][]) {
            const [nx, ny] = closestOnSeg(px, py, ax, ay, bx, by);
            const d = Math.hypot(px - nx, py - ny);
            if (d < bestD) {
              bestD = d;
              best = [nx, ny];
            }
          }
        }
      }
    }
  }
  return best ? unproject(best[0], best[1]) : null;
}

/** The point on a flat [x, y, …] line closest to p: its distance, segment index, and position t along that segment. */
function nearestOnLine(p: number[], px: number, py: number) {
  let best = { d: Infinity, i: 0, t: 0, pt: [p[0]!, p[1]!] as Pt };
  for (let i = 0; i + 3 < p.length; i += 2) {
    const [x, y, t] = closestOnSeg(px, py, p[i]!, p[i + 1]!, p[i + 2]!, p[i + 3]!);
    const d = Math.hypot(px - x, py - y);
    if (d < best.d) best = { d, i: i / 2, t, pt: [x, y] };
  }
  return best;
}

/** Points along `street` from its crossing with `from` to its crossing with `to`, as [lat, lng] pairs. */
export async function streetBetween(
  street: string,
  from: string,
  to: string,
): Promise<LatLng[] | null> {
  const A = await findIntersection(street, from);
  const B = await findIntersection(street, to);
  if (!A || !B) return null;
  const pa = project(A[0], A[1]);
  const pb = project(B[0], B[1]);
  let best: {
    ln: StreetLine;
    na: ReturnType<typeof nearestOnLine>;
    nb: ReturnType<typeof nearestOnLine>;
    score: number;
  } | null = null;
  for (const ln of streetsNamed(street)) {
    const na = nearestOnLine(ln.pts, pa[0], pa[1]);
    const nb = nearestOnLine(ln.pts, pb[0], pb[1]);
    if (!best || na.d + nb.d < best.score) best = { ln, na, nb, score: na.d + nb.d };
  }
  if (!best || best.score > 30) return [A, B]; // street is split oddly: fall back to a straight line
  let { na, nb } = best;
  let flip = false;
  if (na.i > nb.i || (na.i === nb.i && na.t > nb.t)) {
    [na, nb] = [nb, na];
    flip = true;
  }
  const p = best.ln.pts;
  const out: Pt[] = [na.pt];
  for (let k = na.i + 1; k <= nb.i; k++) out.push([p[2 * k]!, p[2 * k + 1]!]);
  out.push(nb.pt);
  if (flip) out.reverse();
  return out.map(([x, y]) => unproject(x, y));
}
