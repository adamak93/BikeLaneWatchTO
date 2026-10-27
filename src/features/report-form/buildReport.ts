// The Bluesky post the report form writes. Same format as v1, because the Worker parses it back
// (parseFields in shared/core.ts) and existing posts must keep working.
import type { LatLng } from '../../shared/types.ts';

export const WHAT_OPTIONS = [
  'Crew removing lane',
  'Crew/equipment staging',
  'Bollards or curbs removed',
  'Posted notice of upcoming work',
] as const;

export interface ReportFields {
  what: string;
  where: string;
  heading: string;
  /** The datetime-local value, in Toronto time: "2026-10-14T07:30". */
  when: string;
  video: string;
  pin: LatLng | null;
}

export function buildReport(f: ReportFields, hashtag: string): string {
  const lines = [`🚧 ${f.what.trim()} #${hashtag}`, `Where: ${f.where.trim() || '…'}`];
  if (f.heading.trim()) lines.push(`Heading: ${f.heading.trim()}`);
  lines.push(`When: ${f.when.replace('T', ' ') || '…'}`);
  if (f.pin) lines.push(`GPS: ${f.pin[0].toFixed(5)},${f.pin[1].toFixed(5)}`);
  if (f.video.trim()) lines.push(f.video.trim());
  return lines.join('\n');
}

/** Bluesky's limit is 300 graphemes (what people see as characters), not code units. */
export const BLUESKY_LIMIT = 300;
export const graphemes = (s: string) =>
  typeof Intl.Segmenter === 'function'
    ? [...new Intl.Segmenter().segment(s)].length
    : [...s].length;

export const composeUrl = (text: string) =>
  `https://bsky.app/intent/compose?text=${encodeURIComponent(text)}`;

export const tipMailto = (email: string, text: string) =>
  `mailto:${email}?subject=${encodeURIComponent('Bike Lane Watch tip')}&body=${encodeURIComponent(`${text}\n\n(Attach photos or video.)`)}`;
