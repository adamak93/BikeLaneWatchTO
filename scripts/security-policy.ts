// The Content-Security-Policy, added to index.html at build time only (the dev server needs inline
// scripts for hot reloading). It's a <meta> tag so it also works on hosts that ignore _headers.
// Adding an outside service? Add its host here; scripts/check-build.ts fails if the code calls a
// host this policy doesn't allow.
import type { Plugin } from 'vite';

export const POLICY: Record<string, string[]> = {
  'default-src': ["'self'"],
  'script-src': ["'self'"],
  // The map renderer sets style attributes on SVG elements.
  'style-src': ["'self'", "'unsafe-inline'"],
  // Bluesky avatars, photos and video thumbnails.
  'img-src': ["'self'", 'data:', 'https://cdn.bsky.app', 'https://video.bsky.app'],
  // Bluesky's public API (when the Worker's data is stale) and address lookups.
  'connect-src': [
    "'self'",
    'https://api.bsky.app',
    'https://public.api.bsky.app',
    'https://nominatim.openstreetmap.org',
  ],
  'frame-src': ["'none'"],
  'manifest-src': ["'self'"],
  'object-src': ["'none'"],
  'base-uri': ["'none'"],
  'form-action': ["'none'"],
};

export const policyString = () =>
  Object.entries(POLICY)
    .map(([k, v]) => `${k} ${v.join(' ')}`)
    .join('; ');

export function securityPolicy(): Plugin {
  return {
    name: 'blw-security-policy',
    apply: 'build',
    transformIndexHtml: () => [
      {
        tag: 'meta',
        attrs: { 'http-equiv': 'Content-Security-Policy', content: policyString() },
        injectTo: 'head-prepend',
      },
    ],
  };
}
