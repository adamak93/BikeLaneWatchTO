/* `npm run dev:permits`: the dev server also answers /api/status with the City's live permits, run
 * through the Worker's own code (worker/permits.js), so the City work layers can be tried without
 * Wrangler. Reports are left out (bluesky: null), so the browser reads Bluesky itself, as it does
 * without a Worker. For the real Worker (both timers, KV), use `npm run dev:worker` instead.
 */
import type { Plugin } from 'vite'
import * as Permits from '../worker/permits.js'

const CACHE_MS = 15 * 60e3

export function devPermits(): Plugin {
  let cache: { at: number; body: string } | null = null
  let seen = {}

  async function status(): Promise<string> {
    if (cache && Date.now() - cache.at < CACHE_MS) return cache.body
    const res = await fetch(Permits.FEED_URL, { signal: AbortSignal.timeout(30000) })
    if (!res.ok) throw new Error(`road restrictions: HTTP ${res.status}`)
    const r = Permits.update(await res.text(), seen)
    seen = r.seen
    const now = new Date().toISOString()
    // Shaped like the Worker's /api/status (worker/index.js).
    const body = JSON.stringify({
      v: 1, generated: now, bluesky: null, errors: {},
      permits: { checked: now, changed: now, data: { works: r.works, review: r.review, cityWork: r.cityWork } },
    })
    console.log(`  permits: ${r.works.length} removal, ${r.cityWork.length} other City work (from the City's live feed)`)
    cache = { at: Date.now(), body }
    return body
  }

  return {
    name: 'dev-permits',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/api/status', (_req, res) => {
        status().then(
          (body) => {
            res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }).end(body)
          },
          (e: Error) => {
            console.log(`  /api/status failed: ${e.message}`)
            res.writeHead(502, { 'Content-Type': 'text/plain' }).end(e.message)
          },
        )
      })
    },
  }
}
