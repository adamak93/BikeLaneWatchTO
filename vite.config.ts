/* Vite builds the site (index.html + src/) into dist/, and Vitest runs the tests with the same settings.
 * The Cloudflare Worker (src/worker) is built separately by Wrangler (see wrangler.jsonc).
 */
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';
import { securityPolicy } from './tools/security-policy.ts';
import { basemapVersion, devPermits, siteMeta } from './tools/vite-plugins.ts';

export default defineConfig(({ mode }) => ({
  plugins: [
    react(),
    tailwindcss(),
    securityPolicy(),
    siteMeta(),
    ...(mode === 'permits' ? [devPermits()] : []),
  ],
  define: { __BASEMAP_VERSION__: JSON.stringify(basemapVersion()) },
  server: { port: 8000 },
  preview: { port: 8000 },
  build: {
    // The map and content are small enough that one bundle loads faster than several.
    chunkSizeWarningLimit: 400,
  },
  test: {
    // Pure logic runs under Node. Component tests opt in to a browser-like DOM with a
    // `// @vitest-environment jsdom` comment at the top of the file.
    environment: 'node',
    setupFiles: ['src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
  },
}));
