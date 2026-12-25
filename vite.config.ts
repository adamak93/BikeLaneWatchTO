import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'
import { CONFIG } from './src/constants/config.ts'
import { devPermits } from './tools/dev-permits.ts'

// Content-Security-Policy for the built site. Every outside service the app talks to must be listed:
//   img-src      cdn.bsky.app / video.bsky.app: report photos, video thumbnails and avatars;
//                opendata.toronto.ca: traffic camera images
//   connect-src  api.bsky.app / public.api.bsky.app: the Bluesky reader (src/lib/bluesky/reader.ts);
//                bsky.social: the site account's atmo.rsvp events, when the Worker's copy is stale (src/services/accountEvents.ts);
//                nominatim.openstreetmap.org: geocoding (src/services/geocode.ts)
// 'unsafe-inline' styles: React sets style attributes. frame-ancestors is in public/_headers
// (it's ignored in a <meta> tag).
const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: https://cdn.bsky.app https://video.bsky.app https://opendata.toronto.ca",
  "connect-src 'self' https://api.bsky.app https://public.api.bsky.app https://bsky.social https://nominatim.openstreetmap.org",
  "frame-src 'none'",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ')

/** Production-only changes to index.html: the CSP (the dev server injects inline scripts it would
 *  block), and an absolute og:image URL when CONFIG.SITE_URL is set. */
function productionHead(): Plugin {
  return {
    name: 'production-head',
    apply: 'build',
    transformIndexHtml(html) {
      const marker = /<!-- The Content-Security-Policy is added here[^>]*-->/
      if (!marker.test(html)) throw new Error('index.html is missing the Content-Security-Policy placeholder comment')
      html = html.replace(marker, `<meta http-equiv="Content-Security-Policy" content="${CSP}" />`)
      if (CONFIG.SITE_URL) {
        html = html.replace('content="/og.jpg"', `content="${new URL('og.jpg', CONFIG.SITE_URL)}"`)
      }
      return html
    },
  }
}

// https://vite.dev/config/
// `vite --mode permits` (npm run dev:permits) also answers /api/status with the City's live permits.
export default defineConfig(({ mode }) => ({
  plugins: [react(), productionHead(), mode === 'permits' && devPermits()],
}))
