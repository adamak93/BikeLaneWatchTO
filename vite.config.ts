import { cloudflare } from '@cloudflare/vite-plugin';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { basemapVersion } from './scripts/hash.ts';
import { content } from './scripts/content/plugin.ts';
import { securityPolicy } from './scripts/security-policy.ts';
import { siteMeta } from './scripts/site-meta.ts';

// The Cloudflare plugin runs the Worker (src/worker, configured in wrangler.jsonc) alongside the app,
// so `npm run dev` serves both, and `npm run build` outputs both into dist/.
export default defineConfig({
  // Relative URLs, so the build also works from a subfolder (e.g. GitHub Pages project sites).
  // Routing is in the URL hash, so the page itself is always at the root.
  base: './',
  plugins: [react(), content(), securityPolicy(), siteMeta(), cloudflare()],
  define: { __BASEMAP_VERSION__: JSON.stringify(basemapVersion()) },
});
