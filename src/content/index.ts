/* The site's words: every .md file in this folder, as raw text. Copied from legacy/site/content/ (the
 * format is in CONTENT.md). Vite finds the files at build time, so a new file shows up by itself: no
 * list.txt for events. Each file is its own small chunk, loaded the first time it's asked for.
 * Files starting with _ (like events/_template.md) are left out.
 */

const files = import.meta.glob<string>(['./**/*.md', '!./**/_*.md'], { query: '?raw', import: 'default' })

/** Paths like "info/privacy.md", for every content file. */
export const contentPaths = Object.keys(files).map((k) => k.slice(2))

/** Paths of the event files ("events/2026-11-14-bike-lane-town-hall.md"), sorted by name, so by date. */
export const eventPaths = contentPaths.filter((p) => p.startsWith('events/')).sort()

/** The raw Markdown of one file, e.g. loadContent('info/privacy.md'). Rejects if there's no such file. */
export function loadContent(path: string): Promise<string> {
  const load = files[`./${path}`]
  return load ? load() : Promise.reject(new Error(`No content file "${path}" in src/content/`))
}
