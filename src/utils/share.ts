/** The phone's share sheet, or copies the link where there isn't one (desktop). Ported from site/js/lib/dom.js. */
export async function share(title: string, url: string, text = '', onCopied?: () => void): Promise<void> {
  if (navigator.share) {
    try {
      await navigator.share({ title, text, url })
      return
    } catch (e) {
      if ((e as Error).name === 'AbortError') return // the visitor closed the share sheet
    }
  }
  try {
    await navigator.clipboard.writeText(url)
    onCopied?.()
  } catch {
    prompt('Copy this link:', url)
  }
}
