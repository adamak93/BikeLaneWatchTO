/* /api/status from the site's Cloudflare Worker (worker/index.js): Bluesky reports and City permits,
 * saved on a timer. Callers that ask within a few seconds of each other share one request.
 */
let pending = null;
let pendingAt = 0;

export function loadStatus() {
  if (pending && Date.now() - pendingAt < 5000) return pending;
  pendingAt = Date.now();
  pending = fetch('/api/status', { cache: 'no-cache' })
    .then((r) => (r.ok ? r.json() : null))
    .catch(() => null);
  return pending;
}

/** The Worker saves at least every 15 min (reports) and 60 min (permits); older than `minutes` means it's stuck. */
export const fresh = (part, minutes) => part?.data && Date.now() - Date.parse(part.checked) < minutes * 60e3;
