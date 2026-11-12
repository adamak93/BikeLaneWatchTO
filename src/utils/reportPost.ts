/* The Bluesky post a crew report becomes. Ported from buildReport() in legacy/site/js/report-form.js.
 * It's written in the format parseFields() reads back (lib/bluesky/fields.ts): Where:, Heading:, When:, GPS:.
 */
import type { LatLng } from '../types/geo'

export interface ReportForm {
  what: string
  where: string
  heading: string
  /** From <input type="datetime-local">: "2026-11-12T14:30". */
  when: string
  video: string
}

/** Bluesky's limit, in graphemes (what people see as characters: an emoji with a skin tone is one). */
export const POST_LIMIT = 300

export function buildReportPost(f: ReportForm, pin: LatLng | null, hashtag: string): string {
  const v = (s: string) => s.trim()
  const lines = [`🚧 ${v(f.what)} #${hashtag}`, `Where: ${v(f.where) || '…'}`]
  if (v(f.heading)) lines.push(`Heading: ${v(f.heading)}`)
  lines.push(`When: ${v(f.when).replace('T', ' ') || '…'}`)
  if (pin) lines.push(`GPS: ${pin[0].toFixed(5)},${pin[1].toFixed(5)}`)
  if (v(f.video)) lines.push(v(f.video))
  return lines.join('\n')
}

export const graphemes = (s: string): number =>
  typeof Intl.Segmenter === 'function' ? [...new Intl.Segmenter().segment(s)].length : [...s].length

/** Bluesky's composer with the post filled in. People add their photos or video there. */
export const composeUrl = (text: string): string => `https://bsky.app/intent/compose?text=${encodeURIComponent(text)}`

/** An email with the report, for people without Bluesky (only when TIPS_EMAIL is set). */
export const tipMailto = (email: string, text: string): string =>
  `mailto:${email}?subject=${encodeURIComponent('Bike Lane Watch tip')}&body=${encodeURIComponent(`${text}\n\n(Attach photos or video.)`)}`
