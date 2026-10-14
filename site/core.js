/* Pure logic shared by the site and the automated checks (tools/check.mjs).
 * No DOM, no network: Bluesky post → report/stream item, Toronto time handling, link safety.
 */
(() => {
  'use strict';

  const TZ = 'America/Toronto';
  const BOX = { s: 43.55, n: 43.90, w: -79.70, e: -79.05 };          // anything outside isn't Toronto
  const PARENT = (globalThis.location && globalThis.location.hostname) || 'localhost'; // Twitch embed parent
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const safeUrl = (u) => { try { const x = new URL(u); return /^https?:$/.test(x.protocol) ? x.href : null; } catch { return null; } };

  // ───────── Time (Toronto) ─────────
  function tzOffsetMin(date) {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
      timeZone: TZ, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
    }).formatToParts(date).map((x) => [x.type, x.value]));
    return Math.round((Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute) - date.getTime()) / 60000);
  }
  function torontoToDate(ymd, hm) {
    const [y, m, d] = ymd.split('-').map(Number);
    const [h, mi] = hm.split(':').map(Number);
    const guess = Date.UTC(y, m - 1, d, h, mi);
    let t = guess - tzOffsetMin(new Date(guess)) * 60000;
    t = guess - tzOffsetMin(new Date(t)) * 60000;
    return new Date(t);
  }
  const toLocalInput = (date) => new Date(date.getTime() + tzOffsetMin(date) * 60000).toISOString().slice(0, 16);
  const fmtDate = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ, weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(d);
  const fmtTime = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ, hour: 'numeric', minute: '2-digit' }).format(d);
  function relTime(d) {
    const diff = (d.getTime() - Date.now()) / 60000;
    const rtf = new Intl.RelativeTimeFormat('en', { numeric: 'auto', style: 'short' });
    const a = Math.abs(diff);
    if (a < 1) return 'just now';
    if (a < 60) return rtf.format(Math.round(diff), 'minute');
    if (a < 60 * 36) return rtf.format(Math.round(diff / 60), 'hour');
    return rtf.format(Math.round(diff / 1440), 'day');
  }

  const recOf = (p) => p.record || p.value || {};
  const optedOut = (a) => (a?.labels || []).some((l) => l.val === '!no-unauthenticated');
  function tagsOf(p) {
    const rec = recOf(p);
    const f = (rec.facets || []).flatMap((x) => x.features || []).filter((x) => x.$type === 'app.bsky.richtext.facet#tag').map((x) => x.tag.toLowerCase());
    return new Set([...f, ...(rec.tags || []).map((t) => t.toLowerCase())]);
  }
  const hasTag = (p, tag) => tagsOf(p).has(tag) || new RegExp(`#${tag}(?![\\w])`, 'i').test(recOf(p).text || '');
  function quotedRecord(embed) {
    if (!embed) return null;
    const r = embed.$type === 'app.bsky.embed.record#view' ? embed.record
      : embed.$type === 'app.bsky.embed.recordWithMedia#view' ? embed.record?.record : null;
    return r && r.$type === 'app.bsky.embed.record#viewRecord' ? r : null;
  }
  const postUrl = (p) => `https://bsky.app/profile/${p.author.handle || p.author.did}/post/${p.uri.split('/').pop()}`;
  function collectMedia(embed, out, url) {
    if (!embed) return out;
    const t = embed.$type || '';
    if (t.startsWith('app.bsky.embed.images')) (embed.images || []).forEach((i) => out.images.push({ thumb: i.thumb, full: i.fullsize, alt: i.alt }));
    else if (t.startsWith('app.bsky.embed.video')) out.videos.push({ thumb: embed.thumbnail, url, alt: embed.alt });
    else if (t.startsWith('app.bsky.embed.external')) out.links.push({ uri: embed.external?.uri, title: embed.external?.title });
    else if (t.startsWith('app.bsky.embed.recordWithMedia')) collectMedia(embed.media, out, url);
    return out;
  }
  const facetLinks = (rec) => (rec.facets || []).flatMap((f) => f.features || []).filter((f) => f.$type === 'app.bsky.richtext.facet#link').map((f) => ({ uri: f.uri }));

  function parseFields(text) {
    const line = (k) => { const m = text.match(new RegExp(`(?:^|\\n)[^\\S\\n]*\\W{0,3}[^\\S\\n]*(?:${k})[^\\S\\n]*[:\\-–][^\\S\\n]*(.+)`, 'i')); return m ? m[1].trim() : null; };
    const out = { where: line('where|location'), heading: line('heading to|heading|direction|next') };
    const what = line('what') || (text.match(/🚧\s*([^#\n]+)/) || [])[1];
    out.what = what ? what.trim() : null;
    const when = line('when|time|date');
    const m = when && when.match(/(\d{4}-\d{2}-\d{2})[ T](\d{1,2}:\d{2})/);
    if (m) out.when = torontoToDate(m[1], m[2].padStart(5, '0'));
    const g = text.match(/(-?\d{1,2}\.\d{3,})\s*,\s*(-?\d{1,3}\.\d{3,})/) || text.match(/map=\d+\/(-?\d+\.\d+)\/(-?\d+\.\d+)/) || text.match(/mlat=(-?\d+\.\d+)&mlon=(-?\d+\.\d+)/);
    if (g) { const lat = +g[1]; const lng = +g[2]; if (lat >= BOX.s && lat <= BOX.n && lng >= BOX.w && lng <= BOX.e) out.coords = [lat, lng]; }
    return out;
  }

  // Live streams: what we can embed vs. link out to.
  function streamInfo(url) {
    let u; try { u = new URL(url); } catch { return null; }
    const h = u.hostname.replace(/^(www|m)\./, '');
    let id;
    if (h === 'youtu.be') id = u.pathname.slice(1, 12);
    else if (h.endsWith('youtube.com')) id = u.searchParams.get('v') || (u.pathname.match(/^\/(?:live|embed|shorts)\/([\w-]{11})/) || [])[1];
    if (id && /^[\w-]{11}$/.test(id)) return { kind: 'embed', host: 'YouTube', url, embed: `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&playsinline=1`, thumb: `https://i.ytimg.com/vi/${id}/hqdefault.jpg` };
    const ch = u.pathname.split('/')[1];
    if (h === 'twitch.tv' && /^\w{3,25}$/.test(ch || '') && !['videos', 'directory', 'p'].includes(ch)) {
      return { kind: 'embed', host: 'Twitch', url, embed: `https://player.twitch.tv/?channel=${ch}&parent=${PARENT}&autoplay=true`, thumb: `https://static-cdn.jtvnw.net/previews-ttv/live_user_${ch.toLowerCase()}-640x360.jpg` };
    }
    if (h === 'kick.com' && /^[\w-]{3,25}$/.test(ch || '')) return { kind: 'embed', host: 'Kick', url, embed: `https://player.kick.com/${ch}` };
    const hosts = { 'youtube.com': 'YouTube', 'instagram.com': 'Instagram', 'tiktok.com': 'TikTok', 'facebook.com': 'Facebook', 'fb.watch': 'Facebook', 'x.com': 'X', 'twitter.com': 'X', 'periscope.tv': 'Periscope' };
    return hosts[h] ? { kind: 'link', host: hosts[h], url } : null;
  }
  const isLivePost = (text) => /🔴|(^|\n)\W{0,3}\s*live\s*:|#live\b/i.test(text);
  function pickStream(media, url) {
    const infos = media.links.map((l) => streamInfo(l.uri)).filter(Boolean);
    const s = infos.find((i) => i.kind === 'embed') || infos[0];
    if (s) return s;
    if (media.videos.length) return { kind: 'link', host: 'Bluesky video', url, thumb: media.videos[0].thumb };
    return null;
  }

  function toItem(post, { verifiedBy = [], notes = [], cleared = false, evidence = null } = {}) {
    const rec = recOf(post);
    const text = rec.text || '';
    const url = postUrl(post);
    let f = parseFields(text);
    if (!f.where && evidence) f = { ...parseFields(recOf(evidence).text || ''), ...Object.fromEntries(Object.entries(f).filter(([, v]) => v)) };
    const media = collectMedia(post.embed, { images: [], videos: [], links: [] }, url);
    facetLinks(rec).forEach((l) => media.links.push(l));
    if (evidence) {
      (evidence.embeds || []).forEach((e) => collectMedia(e, media, postUrl(evidence)));
      media.links.push({ uri: postUrl(evidence), title: `Evidence: @${evidence.author.handle}` });
    }
    const seen = new Set();
    media.links = media.links.filter((l) => { const u = safeUrl(l.uri); if (!u || seen.has(u) || u === url) return false; seen.add(u); l.uri = u; return true; });
    const created = new Date(rec.createdAt || post.indexedAt);
    const stream = isLivePost(text) ? pickStream(media, url) : null;
    return {
      id: post.uri, kind: stream ? 'live' : 'sighting', stream, url, text, author: post.author,
      created, when: f.when || created, where: f.where, heading: f.heading, what: f.what,
      coords: f.coords || null, approx: false, media,
      verified: verifiedBy.length > 0, verifiedBy, notes, cleared,
    };
  }

  globalThis.BLWCore = {
    TZ, BOX, esc, safeUrl, tzOffsetMin, torontoToDate, toLocalInput, fmtDate, fmtTime, relTime,
    recOf, optedOut, tagsOf, hasTag, quotedRecord, postUrl, collectMedia, facetLinks,
    parseFields, streamInfo, isLivePost, pickStream, toItem,
  };
})();
