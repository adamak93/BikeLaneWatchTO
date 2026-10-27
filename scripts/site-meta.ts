// Link previews need absolute URLs. When SITE_URL is set in src/shared/config.ts, the build makes the
// preview image absolute and adds og:url and a canonical link (what v1's release.mjs did).
import type { Plugin } from 'vite';
import { config } from '../src/shared/config.ts';
import { hashFile } from './hash.ts';

export function siteMeta(): Plugin {
  return {
    name: 'blw-site-meta',
    apply: 'build',
    transformIndexHtml(html) {
      const site = config.SITE_URL;
      if (!site) return html;
      const image = `${new URL('og.jpg', site)}?v=${hashFile('public/og.jpg')}`;
      return {
        html: html.replace(
          '<meta property="og:image" content="og.jpg" />',
          `<meta property="og:image" content="${image}" />`,
        ),
        tags: [
          { tag: 'meta', attrs: { property: 'og:url', content: site }, injectTo: 'head' },
          { tag: 'link', attrs: { rel: 'canonical', href: site }, injectTo: 'head' },
        ],
      };
    },
  };
}
