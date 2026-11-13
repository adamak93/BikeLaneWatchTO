/* The content files (src/content/, rules in CONTENT.md): they parse cleanly, follow their layout's rules,
 * are all on a page, and their links, photos and event pins work.
 */
import fs from 'node:fs'
import path from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'
import { TAB_PATHS } from '../src/constants/tabs'
import { contentPaths, eventPaths, loadContent } from '../src/content'
import { checkLayout, eventOf, parse, type Layout, type Section } from '../src/lib/markdown'
import { findIntersection } from '../src/lib/vector-map'
import { isPagePath, pathFromHash } from '../src/utils/paths'
import { PUBLIC, SRC, filesUnder, loadMapFromPublic } from './helpers'

/** Where each file is shown: every <Content file="…" layout="…" /> in the app. */
const mounts = filesUnder(SRC)
  .filter((f) => f.endsWith('.tsx') && !f.endsWith(path.join('content', 'Content.tsx'))) // its doc comment has an example
  .flatMap((f) => [...fs.readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/<Content\b[^>]*>/g)])
  .map(([tag]) => ({
    file: tag.match(/\bfile="([^"]+)"/)?.[1] ?? '(not a plain string)',
    layout: (tag.match(/\blayout="([^"]+)"/)?.[1] ?? 'section') as Layout,
  }))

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
    for (const m of mounts) { const s = sections.get(m.file); if (s) all.push(...checkLayout(s, m.layout)) }
    for (const p of eventPaths) all.push(...checkLayout(sections.get(p)!, 'event'))
    expect(all, all.join('\n')).toEqual([])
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
    const photos = mounts.filter((m) => m.layout === 'photo')
    expect(photos.length, 'no photos found (expected the one on Get involved)').toBeGreaterThan(0)
    for (const m of photos) {
      const s = sections.get(m.file)
      if (!s) continue // reported by the check above
      for (const k of ['image', 'imageSmall']) {
        if (s.meta[k]) expect(fs.existsSync(path.join(PUBLIC, s.meta[k])), `${m.file}: "${k}" is ${s.meta[k]}, but there's no such file in public/media/`).toBe(true)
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
