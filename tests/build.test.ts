/* The build output in dist/: file sizes, no inline scripts, and a Content-Security-Policy that lets the
 * site reach every outside service it uses. Skipped while there's no dist/: `npm run check:build` builds
 * it first.
 */
import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { CONFIG } from '../src/constants/config'
import { DIST, SRC, filesUnder } from './helpers'

const built = fs.existsSync(path.join(DIST, 'index.html'))
const read = (f: string) => fs.readFileSync(path.join(DIST, f), 'utf8')
const gzKB = (f: string) => zlib.gzipSync(fs.readFileSync(path.join(DIST, f)), { level: 9 }).length / 1024

/** Outside services, by CSP directive. These hosts come from data (Bluesky's API answers, camera ids), so
 * the source scan below can't find them all on its own. */
const NEEDED: Record<string, string[]> = {
  'connect-src': ['https://api.bsky.app', 'https://public.api.bsky.app', 'https://bsky.social', 'https://nominatim.openstreetmap.org'],
  'img-src': ['https://cdn.bsky.app', 'https://video.bsky.app', 'https://opendata.toronto.ca'],
}
/** Hosts the code only links to (opened in a new tab), never loads from. */
const LINK_ONLY = new Set(['bsky.app', 'atmo.rsvp', 'www.toronto.ca', 'open.toronto.ca', 'www.cbc.ca', 'cp24.com'])
/** Comments name example hosts ('bikelanewatch.ca', API docs): those don't count. */
const withoutComments = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:\\])\/\/.*$/gm, '$1')

describe.skipIf(!built)('build output (dist/)', () => {
  const html = built ? read('index.html') : ''
  const assets = built ? fs.readdirSync(path.join(DIST, 'assets')).map((f) => `assets/${f}`) : []

  it('files stay within their size budgets', () => {
    const budgets: [string, number, number][] = [
      ['basemap/core.json', gzKB('basemap/core.json'), 120],
      ['basemap/streets.json', gzKB('basemap/streets.json'), 220],
    ]
    const entry = html.match(/<script[^>]+src="\/(assets\/[^"]+\.js)"/)?.[1]
    expect(entry, 'no entry script in dist/index.html').toBeTruthy()
    budgets.push([`${entry} (the app)`, gzKB(entry!), 140])
    const js = assets.filter((f) => f.endsWith('.js')).reduce((sum, f) => sum + gzKB(f), 0)
    budgets.push(['all JavaScript', js, 220])
    const css = assets.filter((f) => f.endsWith('.css')).reduce((sum, f) => sum + gzKB(f), 0)
    budgets.push(['all CSS', css, 20])
    const over = budgets.filter(([, kb, max]) => kb > max).map(([f, kb, max]) => `${f}: ${kb.toFixed(0)} KB gzipped (budget ${max})`)
    expect(over, over.join('\n')).toEqual([])
    expect(JSON.parse(read('cameras.json')).cameras.length, 'cameras.json has too few cameras').toBeGreaterThan(300)
  })

  it('every local file index.html references exists, from the site root', () => {
    const refs = [...html.matchAll(/(?:src|href|content)="(\/[^"#?]*)/g)].map((m) => m[1]).filter((r) => !r.startsWith('//') && r !== '/')
    expect(refs.length).toBeGreaterThan(3)
    const missing = refs.filter((r) => !fs.existsSync(path.join(DIST, r)))
    expect(missing, `missing from dist/: ${missing.join(', ')}`).toEqual([])
    const relative = [...html.matchAll(/(?:src|href)="(?![a-z]+:|\/|#)([^"]+)"/g)].map((m) => m[1])
    expect(relative, 'use paths from the site root, or they break on /info and /map/…').toEqual([])
    expect(fs.existsSync(path.join(DIST, '_headers')), 'dist/_headers (from public/)').toBe(true)
  })

  it('no inline scripts or event handlers (the CSP would block them)', () => {
    expect(html, 'inline <script> in index.html').not.toMatch(/<script(?![^>]*\ssrc=)[^>]*>/i)
    expect(html, 'inline on…= handler in index.html').not.toMatch(/\son[a-z]+\s*=\s*["']/i)
  })

  it('the Content-Security-Policy allows every outside service the code uses', () => {
    const csp = html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/)?.[1]
    expect(csp, 'no Content-Security-Policy in dist/index.html (added by vite.config.ts)').toBeTruthy()
    const directive = (name: string) => csp!.split(';').map((d) => d.trim().split(/\s+/)).find(([n]) => n === name)?.slice(1) ?? []
    for (const [d, hosts] of Object.entries(NEEDED)) for (const h of hosts) expect(directive(d), `${d} is missing ${h}`).toContain(h)
    expect(directive('script-src')).toEqual(["'self'"])

    // Every https:// host named in the app's code is either allowed by the CSP or only linked to.
    const allowed = new Set(Object.keys(NEEDED).flatMap(directive).filter((s) => s.startsWith('https://')).map((s) => new URL(s).host))
    if (CONFIG.SITE_URL) allowed.add(new URL(CONFIG.SITE_URL).host) // the site itself: 'self'
    const unknown = new Set<string>()
    for (const f of filesUnder(SRC).filter((f) => /\.tsx?$/.test(f))) {
      for (const [, host] of withoutComments(fs.readFileSync(f, 'utf8')).matchAll(/https:\/\/([a-z0-9.-]+\.[a-z]{2,})/gi)) {
        if (!allowed.has(host) && !LINK_ONLY.has(host)) unknown.add(`${host} (${path.relative(SRC, f)})`)
      }
    }
    expect([...unknown], 'new outside hosts: add them to the CSP in vite.config.ts and NEEDED here, or to LINK_ONLY if the site only links to them').toEqual([])
    // And the hosts in NEEDED are still used, so this list doesn't go stale.
    const code = filesUnder(SRC).filter((f) => /\.tsx?$/.test(f)).map((f) => fs.readFileSync(f, 'utf8')).join('\n')
    for (const h of ['api.bsky.app', 'bsky.social/xrpc', 'nominatim.openstreetmap.org', 'opendata.toronto.ca']) expect(code, `expected ${h} in src/ (update NEEDED if it was removed)`).toContain(h)
  })
})
