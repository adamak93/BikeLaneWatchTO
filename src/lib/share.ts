// Sharing links: the phone's share sheet, or copying the link on desktop.

/** A link to a part of the site (#map, #map/<id>, #info), without ?demo. */
export function linkTo(hash: string, loc: Location = location): string {
  const search = loc.search.replace(/[?&]demo\b[^&]*/, '').replace(/^&/, '?');
  return `${loc.origin}${loc.pathname}${search}#${hash}`;
}

export type ShareResult = 'shared' | 'copied' | 'prompted' | 'cancelled';

export async function share(title: string, url: string, text = ''): Promise<ShareResult> {
  if (navigator.share) {
    try {
      await navigator.share({ title, text, url });
      return 'shared';
    } catch (e) {
      if ((e as Error).name === 'AbortError') return 'cancelled';
    }
  }
  try {
    await navigator.clipboard.writeText(url);
    return 'copied';
  } catch {
    prompt('Copy this link:', url);
    return 'prompted';
  }
}
