/* Reads crew reports from Bluesky's public, logged-out API. Shared by the site (app.js)
 * and the Cloudflare Worker (worker/index.js), which runs the same code on a timer.
 * No DOM: needs only fetch, URLSearchParams and core.js.
 */
(() => {
  'use strict';

  const BSKY = ['https://api.bsky.app/xrpc', 'https://public.api.bsky.app/xrpc'];

  function create(C, Core) {
    const TAG = C.HASHTAG.replace(/^#/, '');
    const TAG_LC = TAG.toLowerCase();
    const { recOf, optedOut, tagsOf, quotedRecord, toItem } = Core;
    const hasTag = (p, tag = TAG_LC) => Core.hasTag(p, tag);

    async function xrpc(method, params) {
      const qs = new URLSearchParams(params).toString();
      let err;
      for (const base of BSKY) {
        try {
          const r = await fetch(`${base}/${method}?${qs}`);
          if (r.ok) return await r.json();
          err = new Error(`${method}: HTTP ${r.status}`);
        } catch (e) { err = e; }
      }
      throw err;
    }

    async function resolveTrustedSources() {
      if (!C.TRUSTED_SOURCES.length) return [];
      try { return (await xrpc('app.bsky.actor.getProfiles', C.TRUSTED_SOURCES.map((h) => ['actors', h.replace(/^@/, '')]))).profiles; }
      catch { return C.TRUSTED_SOURCES.map((h) => ({ handle: h.replace(/^@/, '') })); }
    }

    // The logged-out API rejects `since`, so page by latest and stop at the cutoff.
    const newerThan = (p, cutoff) => new Date(recOf(p).createdAt || p.indexedAt).getTime() >= cutoff;
    async function searchTagged() {
      const cutoff = Date.now() - C.LOOKBACK_HOURS * 3600e3;
      const out = [];
      let cursor;
      for (let page = 0; page < 3; page++) {
        const p = { q: `#${TAG}`, sort: 'latest', limit: '100' };
        if (cursor) p.cursor = cursor;
        const d = await xrpc('app.bsky.feed.searchPosts', p);
        const posts = d.posts || [];
        out.push(...posts.filter((x) => newerThan(x, cutoff)));
        cursor = d.cursor;
        if (!cursor || posts.length < 100 || !posts.every((x) => newerThan(x, cutoff))) break;
      }
      return out;
    }

    async function readTrustedFeeds(mods) {
      const verif = new Map(); const posts = new Map(); const standalone = []; const metaUris = new Set();
      const state = (uri) => { if (!verif.has(uri)) verif.set(uri, { verifiedBy: new Set(), notes: [], cleared: false, rejected: false }); return verif.get(uri); };
      await Promise.all(mods.map(async (m) => {
        let feed;
        try { feed = (await xrpc('app.bsky.feed.getAuthorFeed', { actor: m.did || m.handle, limit: '100', filter: 'posts_no_replies' })).feed; }
        catch (e) { console.warn('Trusted-source feed failed', m.handle, e); return; }
        for (const item of feed) {
          const p = item.post;
          if (item.reason?.$type === 'app.bsky.feed.defs#reasonRepost') {
            if (hasTag(p)) { state(p.uri).verifiedBy.add(m.handle); posts.set(p.uri, p); }
            continue;
          }
          if (!hasTag(p)) continue;
          const q = quotedRecord(p.embed);
          if (q && hasTag(q)) {
            metaUris.add(p.uri);
            const s = state(q.uri);
            const tags = tagsOf(p);
            const note = (recOf(p).text || '').replace(new RegExp(`#(${TAG}|${C.CLEARED_TAG}|${C.REJECT_TAG})\\b`, 'gi'), '').trim();
            if (tags.has(C.REJECT_TAG.toLowerCase())) { s.rejected = true; continue; }
            if (tags.has(C.CLEARED_TAG.toLowerCase())) s.cleared = true;
            s.verifiedBy.add(m.handle);
            if (note) s.notes.push({ by: m.handle, text: note });
          } else {
            standalone.push({ post: p, by: m.handle, evidence: q });
          }
        }
      }));
      return { verif, posts, standalone, metaUris };
    }

    async function fetchPosts(uris) {
      const out = [];
      for (let i = 0; i < uris.length; i += 25) {
        try { out.push(...(await xrpc('app.bsky.feed.getPosts', uris.slice(i, i + 25).map((u) => ['uris', u]))).posts); }
        catch (e) { console.warn('getPosts failed', e); }
      }
      return out;
    }

    async function loadItems(mods) {
      let searchFailed = false;
      const [tagged, feeds] = await Promise.all([
        searchTagged().catch((e) => { searchFailed = true; console.warn(e); return []; }),
        readTrustedFeeds(mods),
      ]);
      const { verif, posts, standalone, metaUris } = feeds;
      const byUri = new Map();
      for (const p of tagged) {
        if (metaUris.has(p.uri) || optedOut(p.author)) continue;
        const q = quotedRecord(p.embed);
        if (q && hasTag(q)) continue; // commentary on another report
        byUri.set(p.uri, p);
      }
      posts.forEach((p, uri) => byUri.set(uri, p));
      (await fetchPosts([...verif.keys()].filter((u) => !byUri.has(u)))).forEach((p) => byUri.set(p.uri, p));

      const list = standalone.map((s) => toItem(s.post, { verifiedBy: [s.by], evidence: s.evidence }));
      const standaloneUris = new Set(standalone.map((s) => s.post.uri));
      const modDids = new Set(mods.map((m) => m.did).filter(Boolean));
      for (const [uri, p] of byUri) {
        if (standaloneUris.has(uri)) continue;
        if (modDids.has(p.author.did) && !verif.has(uri)) continue;
        const v = verif.get(uri);
        if (v?.rejected && !v.verifiedBy.size) continue;
        list.push(toItem(p, v ? { verifiedBy: [...v.verifiedBy], notes: v.notes, cleared: v.cleared } : {}));
      }
      return { list, searchFailed };
    }

    return { resolveTrustedSources, loadItems };
  }

  globalThis.BLWBluesky = { create };
})();
