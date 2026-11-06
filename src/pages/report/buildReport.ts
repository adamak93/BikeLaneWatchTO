/* The Bluesky post the "Report a crew" form writes. Pure, so it's tested directly. The lines match
 * what parseFields() in src/shared/core.ts reads back, so a post from the form always lands on the map.
 */
import type { LatLng } from '../../shared/types.ts';

export interface ReportForm {
  what: string;
  where: string;
  heading: string;
  /** 'YYYY-MM-DDTHH:MM', Toronto time (from <input type="datetime-local">) */
  when: string;
  video: string;
  pin: LatLng | null;
}

export const WHAT_OPTIONS = [
  'Crew removing lane',
  'Crew/equipment staging',
  'Bollards or curbs removed',
  'Posted notice of upcoming work',
];

/** Bluesky's limit, counted in graphemes (what people see as characters, emoji included). */
export const BLUESKY_LIMIT = 300;

export function buildReport(f: ReportForm, tag: string) {
  const v = (s: string) => s.trim();
  const lines = [`🚧 ${v(f.what)} #${tag}`, `Where: ${v(f.where) || '…'}`];
  if (v(f.heading)) lines.push(`Heading: ${v(f.heading)}`);
  lines.push(`When: ${v(f.when).replace('T', ' ') || '…'}`);
  if (f.pin) lines.push(`GPS: ${f.pin[0].toFixed(5)},${f.pin[1].toFixed(5)}`);
  if (v(f.video)) lines.push(v(f.video));
  return lines.join('\n');
}

export const graphemes = (s: string) =>
  typeof Intl.Segmenter === 'function'
    ? [...new Intl.Segmenter().segment(s)].length
    : [...s].length;

/** Opens Bluesky's composer with the post filled in. The visitor adds photos and posts it themselves. */
export const composeUrl = (text: string) =>
  `https://bsky.app/intent/compose?text=${encodeURIComponent(text)}`;

export const tipMailto = (email: string, text: string) =>
  `mailto:${email}?subject=${encodeURIComponent('Bike Lane Watch tip')}&body=${encodeURIComponent(`${text}\n\n(Attach photos or video.)`)}`;
