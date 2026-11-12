/* Spotting livestream posts. The site doesn't show livestreams any more (the old Live tab is parked on the
 * feature/live-tab branch), so these posts are recognised only to keep them out of the crew reports.
 * Ported from streamInfo(), isLivePost() and pickStream() in site/js/shared/core.js.
 */
import type { ReportMedia } from '../../types/report'

/** Sites whose links count as a stream on a live post, even without a recognisable video or channel. */
const STREAM_HOSTS = new Set(['youtube.com', 'instagram.com', 'tiktok.com', 'facebook.com', 'fb.watch', 'x.com', 'twitter.com', 'periscope.tv'])
const TWITCH_NOT_CHANNELS = new Set(['videos', 'directory', 'p'])

/** A link to a livestream or video we recognise: a YouTube video, a Twitch or Kick channel, or a social site. */
export function isStreamLink(url: string): boolean {
  let u: URL
  try { u = new URL(url) } catch { return false }
  const host = u.hostname.replace(/^(www|m)\./, '')

  let youtubeId: string | null | undefined
  if (host === 'youtu.be') youtubeId = u.pathname.slice(1, 12)
  else if (host.endsWith('youtube.com')) youtubeId = u.searchParams.get('v') || u.pathname.match(/^\/(?:live|embed|shorts)\/([\w-]{11})/)?.[1]
  if (youtubeId && /^[\w-]{11}$/.test(youtubeId)) return true

  const channel = u.pathname.split('/')[1] || ''
  if (host === 'twitch.tv' && /^\w{3,25}$/.test(channel) && !TWITCH_NOT_CHANNELS.has(channel)) return true
  if (host === 'kick.com' && /^[\w-]{3,25}$/.test(channel)) return true
  return STREAM_HOSTS.has(host)
}

/** The text says it's live: 🔴, a "Live:" line, or #live. */
export const isLivePost = (text: string): boolean => /🔴|(^|\n)\W{0,3}\s*live\s*:|#live\b/i.test(text)

/** A live post with something to watch: a stream link, or a video uploaded to Bluesky. */
export const isLivestream = (text: string, media: ReportMedia): boolean =>
  isLivePost(text) && (media.links.some((l) => isStreamLink(l.uri)) || media.videos.length > 0)
