// How a report is named in the list and on the map.
import type { Report } from './types.ts';

const firstLine = (t: string) =>
  t
    .replace(/#\w+/g, '')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/🔴|🚧/g, '')
    .split('\n')
    .map((x) => x.trim())
    .find(Boolean) ?? '';

/** The "Where:" line, else the post's first line (trimmed to 70 characters). */
export function titleOf(r: Pick<Report, 'where' | 'text'>): string {
  if (r.where) return r.where;
  const l = firstLine(r.text);
  return l ? (l.length > 70 ? `${l.slice(0, 68)}…` : l) : 'Location not given';
}
