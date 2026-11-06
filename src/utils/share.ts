/* Sharing links: the phone's share sheet, or copying the link where there isn't one (desktop). */

/** A shareable link to a page of this site, like linkTo('/map/<id>'). Never carries ?demo. */
export const linkTo = (path: string) => new URL(path, location.origin).href;

/** Resolves to a message to show ("Link copied"), or null when the share sheet handled it. */
export async function share(title: string, url: string, text = ''): Promise<string | null> {
  if (navigator.share) {
    try {
      await navigator.share({ title, text, url });
      return null;
    } catch (e) {
      if ((e as Error).name === 'AbortError') return null; // the visitor closed the share sheet
    }
  }
  try {
    await navigator.clipboard.writeText(url);
    return 'Link copied';
  } catch {
    prompt('Copy this link:', url);
    return null;
  }
}
