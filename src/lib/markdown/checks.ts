/* Extra rules for each file's layout (its `layout:` setting), on top of parse()'s. For the checks (and the
 * console in development).
 */
import { TORONTO_BOX as BOX } from '../bluesky/fields'
import { hasLatLng, streetsOf, toDate } from './events'
import { isLayout } from './layouts'
import type { Section } from './types'

const MEDIA = /^\/media\/[a-z0-9-]+\.(jpe?g|png|webp|avif)$/

export function checkLayout(s: Section): string[] {
  const { layout } = s
  const problems: string[] = []
  const need = (k: string, test: (v: string) => unknown, msg: string) => {
    if (!test(s.meta[k] || '')) problems.push(`${s.file}: ${msg}`)
  }
  if (layout === 'hero' && !s.title) problems.push(`${s.file}: the landing page's top needs a "title:"`)
  if (layout === 'photo') {
    need('image', (v) => MEDIA.test(v), '"image" must be a file in public/media/, like /media/cyclists-on-bloor.jpg (lowercase words joined by dashes)')
    if (s.meta.imageSmall) need('imageSmall', (v) => MEDIA.test(v), '"imageSmall" must be a file in public/media/, like /media/cyclists-on-bloor-1024.jpg')
    need('alt', (v) => v.trim().length >= 15, '"alt" must describe the photo for people who can\'t see it, in a sentence (what\'s happening, who\'s there)')
    need('alt', (v) => !/^(image|photo|picture|graphic) of\b/i.test(v.trim()), '"alt" shouldn\'t start with "Photo of" or "Image of": screen readers already say it\'s an image')
  }
  if (layout === 'event') {
    if (!s.title || !s.id) problems.push(`${s.file}: an event needs a "title:" and an "id:"`)
    for (const k of ['starts', 'ends']) need(k, (v) => toDate(v), `"${k}" must be a Toronto date and time like 2026-10-30 18:00`)
    if (s.meta.kind) need('kind', (v) => v.trim().length <= 20, '"kind" is the short label on the event, like Ride, Rally, Talk or Town hall (20 letters at most)')
    if (s.meta.icon) need('icon', (v) => /^\p{Extended_Pictographic}(?:\p{Extended_Pictographic}|\u200d|\ufe0f|\p{Emoji_Modifier})*$/u.test(v.trim()), '"icon" (shown in the map pin) must be one emoji, like 🎤')
    if (s.meta.ride) need('ride', (v) => toDate(v), '"ride" must be a Toronto date and time like 2026-10-30 18:30')
    const [starts, ends] = [toDate(s.meta.starts), toDate(s.meta.ends)]
    if (starts && ends && ends <= starts) problems.push(`${s.file}: "ends" must be after "starts"`)
    need('place', Boolean, '"place" (where to meet, as people should read it) is missing from the top of the file')
    if (hasLatLng(s.meta)) {
      need('lat', (v) => Number(v) > BOX.s && Number(v) < BOX.n, '"lat" must be the meeting spot\'s latitude in Toronto, like 43.66877')
      need('lng', (v) => Number(v) > BOX.w && Number(v) < BOX.e, '"lng" must be the meeting spot\'s longitude in Toronto, like -79.40591')
    } else {
      need('at', streetsOf, '"at" (where the map pin goes) must be an intersection, like "Walmer Rd & Lowther Ave". For a spot that isn\'t at one, use lat and lng instead')
    }
    if (s.meta.link) need('link', (v) => /^https:\/\/\S+$/.test(v), '"link" must start with https://')
  }
  if (layout === 'timeline' && !s.blocks.some((b) => b.t === 'timeline')) {
    problems.push(`${s.file}: "layout: timeline" needs a numbered list of dated entries, like 1. **Oct 13, 2026** What happened. [CBC](https://…)`)
  }
  if (layout === 'accordion' && !s.blocks.some((b) => b.t === 'accordion')) {
    problems.push(`${s.file}: "layout: accordion" needs ### headings: each one and the text under it becomes a section that opens and closes`)
  }
  if (layout === 'emergency') {
    need('eyebrow', Boolean, '"eyebrow" (the line above the number) is missing from the top of the file')
    need('number', Boolean, '"number" (the phone number as shown) is missing from the top of the file')
    need('phone', (v) => /^tel:\+?[\d-]+$/.test(v), '"phone" must be a tel: link, like tel:+18002650451')
  }
  return problems
}

/** Page files: 01-legal-help.section.md (place on the page, name, layout). Events: 2026-11-27-critical-mass.event.md. */
const PAGE_FILE = /^(\d{2})-[a-z0-9]+(?:-[a-z0-9]+)*\.([a-z]+)\.md$/
const EVENT_FILE = /^\d{4}-\d{2}-\d{2}-[a-z0-9]+(?:-[a-z0-9]+)*\.([a-z]+)\.md$/

/** The number at the front of a page file's name ("03-legal-help.section.md" → 3), or null. */
export const pageOrderOf = (path: string): number | null => {
  const m = path.split('/').pop()!.match(PAGE_FILE)
  return m ? Number(m[1]) : null
}

/** A file's name says where it goes and how it looks: "info/03-legal-help.section.md". `path` is relative to src/content/. */
export function checkFileName(path: string, s: Section): string[] {
  const [folder, name = ''] = path.split('/')
  const event = folder === 'events'
  const m = name.match(event ? EVENT_FILE : PAGE_FILE)
  if (!m) {
    return [event
      ? `src/content/${path}: name event files by date, name and layout, like 2026-11-27-critical-mass.event.md`
      : `src/content/${path}: name it by its place on the page, a name and its layout, like 03-legal-help.section.md (lowercase words joined by dashes)`]
  }
  const suffix = m[m.length - 1]
  if (!isLayout(suffix)) return [`src/content/${path}: ".${suffix}.md" isn't a layout; the end of the name must match "layout: ${s.layout}"`]
  if (suffix !== s.layout) return [`src/content/${path}: the name ends in ".${suffix}.md" but the settings say "layout: ${s.layout}". Change one so they match`]
  return []
}
