/* The settings in src/constants/config.ts. */
import { describe, expect, it } from 'vitest'
import { CONFIG } from '../src/constants/config'
import { TORONTO_BOX } from '../src/lib/bluesky/fields'

const DAY = /^\d{4}-\d{2}-\d{2}$/

describe('configuration', () => {
  it('is valid', () => {
    expect(CONFIG.HASHTAG, 'HASHTAG: letters and numbers only, no #').toMatch(/^[A-Za-z0-9_]+$/)
    for (const t of [CONFIG.CLEARED_TAG, CONFIG.REJECT_TAG]) expect(t, 'CLEARED_TAG and REJECT_TAG: letters and numbers only, no #').toMatch(/^[A-Za-z0-9_]+$/)
    expect('MODERATORS' in CONFIG, 'MODERATORS was renamed to TRUSTED_SOURCES').toBe(false)
    for (const h of CONFIG.TRUSTED_SOURCES) expect(h, `trusted source "${h}" doesn't look like a Bluesky handle`).toMatch(/^@?[a-z0-9-]+(\.[a-z0-9-]+)+$/i)
    if (CONFIG.EVENTS_ACCOUNT) expect(CONFIG.EVENTS_ACCOUNT, 'EVENTS_ACCOUNT must be a DID (did:plc:… or did:web:…), or empty').toMatch(/^did:(plc:[a-z2-7]{24}|web:[a-z0-9.-]+)$/)
    if (CONFIG.TIPS_EMAIL) expect(CONFIG.TIPS_EMAIL, 'TIPS_EMAIL is not an email').toMatch(/^[^@\s]+@[^@\s]+\.[^@\s]+$/)
    if (CONFIG.SITE_URL) expect(CONFIG.SITE_URL, 'SITE_URL must start with https:// and end with /').toMatch(/^https:\/\/.+\/$/)
    for (const k of ['LOOKBACK_HOURS', 'EXPIRE_HOURS', 'REFRESH_SECONDS', 'MAP_ZOOM'] as const) expect(CONFIG[k], k).toBeGreaterThan(0)
    const [lat, lng] = CONFIG.MAP_CENTER
    const b = TORONTO_BOX
    expect(lat >= b.s && lat <= b.n && lng >= b.w && lng <= b.e, 'MAP_CENTER must be in Toronto').toBe(true)
  })

  it('ACTIVE_WORKS entries are complete', () => {
    for (const w of CONFIG.ACTIVE_WORKS) {
      const name = `${w.street} ${w.from} → ${w.to}`
      expect(w.street && w.from && w.to, `${name}: needs street, from and to`).toBeTruthy()
      expect(w.start, `${name}: start "${w.start}" must be YYYY-MM-DD`).toMatch(DAY)
      if (w.end) {
        expect(w.end, `${name}: end "${w.end}" must be YYYY-MM-DD, or '' for no end date`).toMatch(DAY)
        expect(w.end >= w.start, `${name}: end is before start`).toBe(true)
      }
      if (w.source) expect(w.source, `${name}: source must be an https:// link`).toMatch(/^https:\/\/\S+$/)
    }
  })

  it('REMOVED_LANES entries are complete', () => {
    for (const r of CONFIG.REMOVED_LANES) {
      const name = `${r.street} ${r.from} → ${r.to}`
      expect(r.street && r.from && r.to, `${name}: needs street, from and to`).toBeTruthy()
      expect(r.when, `${name}: needs when (e.g. 'Late October 2026')`).toBeTruthy()
      if (r.source) expect(r.source, `${name}: source must be an https:// link`).toMatch(/^https:\/\/\S+$/)
    }
  })

  it('setup gaps (warnings only)', () => {
    if (!CONFIG.TRUSTED_SOURCES.length) console.warn('! TRUSTED_SOURCES is empty: nothing can ever show as verified.')
    if (!CONFIG.SITE_URL) console.warn('! SITE_URL is empty: link previews (og:image) need your absolute address.')
    if (!CONFIG.TIPS_EMAIL) console.warn('! TIPS_EMAIL is empty: people without Bluesky have no way to send a tip.')
  })
})
