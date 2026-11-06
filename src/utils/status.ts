/* /api/status from the site's Cloudflare Worker (src/worker): Bluesky reports and City permits,
 * saved on a timer. Callers that ask within a few seconds of each other share one request.
 */
import type { Report, ReportJson, Saved, StatusPayload } from '../shared/types.ts';

let pending: Promise<StatusPayload | null> | null = null;
let pendingAt = 0;

/** The Worker's saved status, or null when there's no Worker (local dev) or it failed. */
export function loadStatus(): Promise<StatusPayload | null> {
  if (pending && Date.now() - pendingAt < 5000) return pending;
  pendingAt = Date.now();
  pending = fetch('/api/status', { cache: 'no-cache' })
    .then((r) => (r.ok ? (r.json() as Promise<StatusPayload>) : null))
    .catch(() => null);
  return pending;
}

/**
 * The Worker saves at least every 15 min (reports) and 60 min (permits). Older than `minutes` means
 * it's stuck, and the site should fall back (or keep what it has).
 */
export const fresh = <T>(
  part: Saved<T> | null | undefined,
  minutes: number,
  now = Date.now(),
): part is Saved<T> => !!part?.data && now - Date.parse(part.checked) < minutes * 60e3;

/** A report from JSON, with real dates again. */
export const revive = (s: ReportJson): Report => ({
  ...s,
  created: new Date(s.created),
  when: new Date(s.when),
});
