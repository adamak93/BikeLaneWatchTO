/* Events: one file each in src/content/events/. Ported from loadEvents() in legacy/site/js/events.js
 * (no list.txt now: every file in the folder is an event, except _template.md).
 */
import { eventPaths, loadContent } from '../content'
import { eventOf, parse } from '../lib/markdown'
import { findIntersection } from '../lib/vector-map'
import type { UpcomingEvent } from '../types/event'

/** Every event, ended or not, sorted by start then end. Files with incomplete settings are skipped (and logged). */
export async function loadEvents(): Promise<UpcomingEvent[]> {
  const loaded = await Promise.all(eventPaths.map(async (path): Promise<UpcomingEvent | null> => {
    try {
      const { section, problems } = parse(await loadContent(path), `content/${path}`)
      if (problems.length) console.warn(`Content problems:\n${problems.join('\n')}`)
      const ev = eventOf(section)
      if (!ev) {
        console.warn(`content/${path}: incomplete settings, so it isn't shown`)
        return null
      }
      // `at: Walmer Rd & Lowther Ave`, found on the map's own street data (offline).
      if (!ev.coords && ev.at) ev.coords = await findIntersection(...ev.at).catch(() => null)
      return { ...ev, content: section }
    } catch (e) {
      console.warn(`content/${path}`, e)
      return null
    }
  }))
  return loaded
    .filter((e) => e !== null)
    .sort((a, b) => a.starts.getTime() - b.starts.getTime() || a.ends.getTime() - b.ends.getTime())
}
