/* The content files (src/content/, rules in CONTENT.md): they parse cleanly, follow their layout's rules,
 * are all on the page their folder names, and their links, photos and event pins work.
 */
import fs from 'node:fs'
import path from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'
import { TAB_PATHS } from '../src/constants/tabs'
import { contentPaths, eventPaths, loadContent } from '../src/content'
import { checkFileName, checkLayout, eventOf, PAGE_FOLDERS, pageOrderOf, parse, type PageFolder, type Section } from '../src/lib/markdown'
import { findIntersection } from '../src/lib/vector-map'
import { isPagePath, pathFromHash } from '../src/utils/paths'
import { PUBLIC, SRC, filesUnder, loadMapFromPublic } from './helpers'

/** Where each file is shown: every <Content file="…" /> in the app, and the source file it's in. */
const mounts = filesUnder(SRC)
  .filter((f) => f.endsWith('.tsx') && !f.endsWith(path.join('content', 'Content.tsx'))) // its doc comment has an example
  .flatMap((f) => [...fs.readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/<Content\b[^>]*>/g)].map(([tag]) => ({
    file: tag.match(/\bfile="([^"]+)"/)?.[1] ?? '(not a plain string)',
    in: path.relative(SRC, f).split(path.sep).join('/'),
  })))

/** The code for each content folder's page: its files may only be placed there. Events are found by folder. */
const PAGE_CODE: Record<PageFolder, string[]> = {
  involved: ['pages/InvolvedPage.tsx'],
  info: ['pages/InfoPage.tsx'],
  map: ['pages/MapPage.tsx', 'components/map/'],
  events: [],
}
const folderOf = (file: string) => file.split('/')[0]

const sections = new Map<string, Section>()
const problems: string[] = []
beforeAll(async () => {
  for (const p of contentPaths) {
    const r = parse(await loadContent(p), `src/content/${p}`)
    sections.set(p, r.section)
    problems.push(...r.problems)
  }
})

describe('content', () => {
  it('every file follows the rules in CONTENT.md', () => {
    const all = [...problems]
    for (const [f, s] of sections) all.push(...checkLayout(s), ...checkFileName(f, s))
    expect(all, all.join('\n')).toEqual([])
  })

  it('the numbers in file names follow the order on the page', () => {
    for (const folder of Object.keys(PAGE_CODE) as PageFolder[]) {
      if (folder === 'events') continue
      const code = PAGE_CODE[folder]
      const where = (src: string) => code.findIndex((a) => src === a || (a.endsWith('/') && src.startsWith(a)))
      // In page order: the page's own files in the order listed above, then top to bottom within each.
      const placed = mounts
        .map((m, i) => ({ ...m, i }))
        .filter((m) => m.file.startsWith(`${folder}/`))
        .sort((a, b) => where(a.in) - where(b.in) || a.i - b.i)
      const numbers = placed.map((m) => pageOrderOf(m.file))
      const ordered = numbers.every((n, k) => n !== null && (k === 0 || n > numbers[k - 1]!))
      expect(ordered, `the files in ${folder}/ are shown in this order, so number them to match:\n${placed.map((m) => `  ${m.file}`).join('\n')}`).toBe(true)
    }
  })

  it('every file is in a page\'s folder, and events (only) use the event layout', () => {
    for (const [f, s] of sections) {
      const folder = folderOf(f)
      expect(folder in PAGE_FOLDERS, `src/content/${f}: put it in the folder of the page it's on: ${Object.keys(PAGE_FOLDERS).map((k) => `${k}/`).join(', ')}`).toBe(true)
      if (folder === 'events') expect(s.layout, `src/content/${f}: files in events/ need "layout: event"`).toBe('event')
      else expect(s.layout, `src/content/${f}: "layout: event" is only for files in events/`).not.toBe('event')
    }
  })

  it('every file is placed on the page its folder names', () => {
    for (const m of mounts) {
      const folder = folderOf(m.file) as PageFolder
      const allowed = PAGE_CODE[folder] ?? []
      expect(
        allowed.some((a) => m.in === a || (a.endsWith('/') && m.in.startsWith(a))),
        `${m.in} shows ${m.file}, but files in ${folder}/ belong on ${PAGE_FOLDERS[folder] ?? 'no page'}: move the file to that page's folder`,
      ).toBe(true)
    }
  })

  it('every file is on a page, and every <Content> has a file', () => {
    expect(mounts.length, 'found no <Content file="…"> in src/').toBeGreaterThan(5)
    const placed = new Set(mounts.map((m) => m.file))
    const missing = [...placed].filter((f) => !contentPaths.includes(f))
    expect(missing, `the app shows ${missing.join(', ')}, which isn't in src/content/`).toEqual([])
    const unused = contentPaths.filter((f) => !placed.has(f) && !eventPaths.includes(f))
    expect(unused, `${unused.join(', ')} isn't shown anywhere: add <Content file="${unused[0]}" /> to a page, or delete the file`).toEqual([])
  })

  it('links between sections go somewhere', () => {
    const pages = [...Object.keys(TAB_PATHS), 'cam']
    const ids = new Map<string, string>()
    for (const [f, s] of sections) {
      if (!s.id) continue
      expect(ids.has(s.id), `${f}: id "${s.id}" is already used by ${ids.get(s.id)}`).toBe(false)
      expect(pages, `${f}: id "${s.id}" is a page name, so #${s.id} links would open that page`).not.toContain(s.id)
      ids.set(s.id, f)
    }
    const links: [string, string][] = []
    for (const [f, s] of sections) { // every link node, however deeply nested
      JSON.stringify(s.blocks, (_, v) => { if (v?.t === 'link' && v.href.startsWith('#')) links.push([f, v.href]); return v })
    }
    for (const [f, hash] of links) {
      const to = pathFromHash(hash)
      expect(to, `${f}: ${hash} isn't a page (use #${Object.keys(TAB_PATHS).join('/…, #')}/…)`).not.toBeNull()
      const [page, id] = to!.split('#')
      if (id) expect(ids.has(id), `${f}: ${hash} points to a section id that doesn't exist`).toBe(true)
      expect(isPagePath(page), `${f}: ${hash} isn't a page`).toBe(true)
    }
  })

  it('every photo exists in public/', () => {
    const photos = [...sections].filter(([, s]) => s.layout === 'photo')
    expect(photos.length, 'no photos found (expected the one on Get involved)').toBeGreaterThan(0)
    for (const [f, s] of photos) {
      for (const k of ['image', 'imageSmall']) {
        if (s.meta[k]) expect(fs.existsSync(path.join(PUBLIC, s.meta[k])), `${f}: "${k}" is ${s.meta[k]}, but there's no such file in public/media/`).toBe(true)
      }
    }
  })

  it('every event\'s map pin can be placed', async () => {
    await loadMapFromPublic()
    for (const p of eventPaths) {
      const ev = eventOf(sections.get(p)!)
      if (!ev) continue // incomplete settings are reported by the rules check
      if (ev.ends.getTime() < Date.now()) {
        console.warn(`! src/content/${p} ended ${ev.ends.toLocaleDateString('en-CA', { timeZone: 'America/Toronto' })}, so it's hidden. You can delete it.`)
      }
      if (ev.coords || !ev.at) continue
      const pt = await findIntersection(...ev.at)
      expect(pt, `src/content/${p}: can't find "${ev.at.join(' & ')}" on the map. Use the City's street names, like "Walmer Rd & Lowther Ave", or give lat and lng instead`).not.toBeNull()
    }
  })
})
