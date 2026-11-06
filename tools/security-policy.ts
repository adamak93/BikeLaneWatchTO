/* The Content-Security-Policy: which outside services the page may load from or talk to. Added to
 * index.html by the build only, because the dev server needs an inline script the policy blocks.
 * Adding an outside service? Add it here; src/test/security-policy.test.ts fails if code uses a host
 * that isn't listed.
 */
import type { Plugin } from 'vite';

export const CSP: Record<string, string[]> = {
  'default-src': ["'self'"],
  'script-src': ["'self'"],
  'style-src': ["'self'", "'unsafe-inline'"],
  // Bluesky photos and video thumbnails; livestream thumbnails (YouTube, Twitch)
  'img-src': ["'self'", 'data:', 'https://cdn.bsky.app', 'https://video.bsky.app', 'https://i.ytimg.com', 'https://static-cdn.jtvnw.net'],
  // Bluesky's public API (when the Worker is missing or stale), and address lookup
  'connect-src': ["'self'", 'https://api.bsky.app', 'https://public.api.bsky.app', 'https://nominatim.openstreetmap.org'],
  // Livestream players (parked: not shown yet, kept so the stream code works when it is)
  'frame-src': ['https://www.youtube-nocookie.com', 'https://player.twitch.tv', 'https://player.kick.com'],
  'manifest-src': ["'self'"],
  'object-src': ["'none'"],
  'base-uri': ["'none'"],
  'form-action': ["'none'"],
}; // prettier-ignore

export const cspString = () =>
  Object.entries(CSP)
    .map(([k, v]) => `${k} ${v.join(' ')}`)
    .join('; ');

/** Vite plugin: puts the policy in the built index.html, so it applies on any host (GitHub Pages too). */
export function securityPolicy(): Plugin {
  return {
    name: 'security-policy',
    apply: 'build',
    transformIndexHtml: (html) =>
      html.replace(
        '<meta charset="utf-8" />',
        `<meta charset="utf-8" />\n    <meta http-equiv="Content-Security-Policy" content="${cspString()}" />`,
      ),
  };
}
