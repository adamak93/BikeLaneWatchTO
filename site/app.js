/* Bike Lane Watch TO — fully static client. No accounts, no backend.
 *  • Crew reports: public Bluesky posts tagged #HASHTAG
 *  • Verification: a trusted-source account reposts / quote-posts the report
 *  • Traffic cameras: City of Toronto Open Data (list in cameras.json, images live)
 *  • Tabs + deep links via the URL hash: #map, #info, #map/<id>, #cam/<id>
 */
(() => {
  'use strict';

  const C = window.SITE_CONFIG;
  const TAG = C.HASHTAG.replace(/^#/, '');
  const TAG_LC = TAG.toLowerCase();
  const DEMO = new URLSearchParams(location.search).has('demo');
  const BSKY = ['https://api.bsky.app/xrpc', 'https://public.api.bsky.app/xrpc'];
  const BOX = { s: 43.55, n: 43.90, w: -79.70, e: -79.05 };
  const BASEMAP_VERSION = '2026-10-14d'; // bump after re-running tools/build-basemap.py
  const CAM_IMG = (id) => `https://opendata.toronto.ca/transportation/tmc/rescucameraimages/CameraImages/loc${id}.jpg?t=${Math.floor(Date.now() / 60000)}`;

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } },
  };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  const {
    esc, safeUrl, toLocalInput, torontoToDate, fmtDate, fmtTime, relTime, recOf, optedOut, tagsOf, quotedRecord, postUrl, toItem,
  } = window.BLWCore;
  const hasTag = (p, tag = TAG_LC) => window.BLWCore.hasTag(p, tag);

  // ───────── Bluesky ─────────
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

  // ───────── Geocoding (cached, rate-limited) ─────────
  const geoCache = store.get('geo:v2', {});
  let lastNom = 0;
  const ABBR = { st: 'Street', ave: 'Avenue', av: 'Avenue', rd: 'Road', blvd: 'Boulevard', dr: 'Drive', cres: 'Crescent', pl: 'Place', ct: 'Court', pkwy: 'Parkway', w: 'West', e: 'East', n: 'North', s: 'South' };
  const expand = (s) => s.trim().replace(/\./g, '').split(/\s+/).map((w) => ABBR[w.toLowerCase()] || w).join(' ');
  async function nominatim(q) {
    const wait = 1100 - (Date.now() - lastNom);
    if (wait > 0) await sleep(wait);
    lastNom = Date.now();
    const d = await (await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=ca&bounded=1&viewbox=${BOX.w},${BOX.n},${BOX.e},${BOX.s}&q=${encodeURIComponent(q)}`)).json();
    return d[0] ? [+d[0].lat, +d[0].lon] : null;
  }
  async function geocode(where) {
    const key = where.toLowerCase().trim();
    if (key in geoCache) return geoCache[key];
    let res = null;
    const parts = where.split(/\s+(?:&|and|at|@|\/)\s+|\s*[&@/]\s*/i).filter(Boolean);
    try {
      if (parts.length === 2) { const pt = await VectorMap.findIntersection(parts[0], parts[1]); if (pt) res = { coords: pt, approx: false }; }
      if (!res) { const pt = await nominatim(`${expand(where)}, Toronto`); if (pt) res = { coords: pt, approx: false }; }
      if (!res && parts.length === 2) { const pt = await nominatim(`${expand(parts[0])}, Toronto`); if (pt) res = { coords: pt, approx: true }; }
    } catch (e) { console.warn('geocode failed', where, e); return null; }
    geoCache[key] = res;
    store.set('geo:v2', geoCache);
    return res;
  }

  // ───────── State ─────────
  let items = [];
  let trustedSources = [];
  let cams = [];
  const isWide = () => matchMedia('(min-width: 900px)').matches;
  let works = []; // confirmed removal work (config.ACTIVE_WORKS), placed on the street network
  let map; let camsDrawn = false; let pinMap; let pinMarker; let pin = null;
  const markers = new Map();
  const prefs = { pending: store.get('pref:pending', false), cams: store.get('pref:cams', false) };

  function statusOf(s) {
    const age = Date.now() - s.when.getTime();
    if (age > C.EXPIRE_HOURS * 3600e3) return 'expired';
    if (s.cleared) return 'cleared';
    if (!s.verified) return 'pending';
    return age < -30 * 60e3 ? 'upcoming' : 'active';
  }
  const visible = (s) => { const st = statusOf(s); return st !== 'expired' && (st !== 'pending' || prefs.pending); };
  const firstLine = (t) => (t || '').replace(/#\w+/g, '').replace(/https?:\/\/\S+/g, '').replace(/🔴|🚧/g, '').split('\n').map((x) => x.trim()).find(Boolean) || '';
  function titleOf(s) {
    if (s.where) return s.where;
    const l = firstLine(s.text);
    return l ? (l.length > 70 ? `${l.slice(0, 68)}…` : l) : 'Location not given';
  }
  const PILL = {
    active: ['pill-verified', 'Verified'], upcoming: ['pill-upcoming', 'Verified · upcoming'], pending: ['pill-pending', 'Unverified'],
    cleared: ['pill-cleared', 'Cleared'],
  };
  const pill = (st) => `<span class="pill ${PILL[st][0]}">${PILL[st][1]}</span>`;

  // ───────── Sharing ─────────
  const linkTo = (hash) => `${location.origin}${location.pathname}${location.search.replace(/[?&]demo\b[^&]*/, '')}#${hash}`;
  async function share(title, url, text = '') {
    if (navigator.share) { try { await navigator.share({ title, text, url }); return; } catch (e) { if (e.name === 'AbortError') return; } }
    try { await navigator.clipboard.writeText(url); toast('Link copied'); } catch { prompt('Copy this link:', url); }
  }
  let toastTimer;
  function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 2200); }

  // ───────── Map ─────────
  const cssVar = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  function initMap() {
    VectorMap.load('map/', BASEMAP_VERSION);
    map = new VectorMap($('#map-view'), { center: C.MAP_CENTER, zoom: C.MAP_ZOOM, locate: true, label: 'Map of crew reports' });
    map.layer('works'); map.layer('cams'); map.layer('items'); // draw order: works, cameras, reports
    map.setLayerVisible('cams', false);
  }
  function renderMarkers() {
    map.clearLayer('items');
    markers.clear();
    const pts = [];
    for (const s of items.filter(visible)) {
      if (!s.coords) continue;
      const st = statusOf(s);
      const color = st === 'pending' || st === 'cleared' ? cssVar('--pending') : cssVar('--crew');
      const m = map.marker('items', s.coords, {
        r: st === 'pending' ? 9 : 12, fill: color, stroke: color, strokeWidth: 3,
        fillOpacity: st === 'pending' ? 0.15 : st === 'cleared' ? 0.35 : 0.85, dash: st === 'pending' ? '4 4' : null,
      }).bindPopup(`<div class="pop-t">${esc(titleOf(s))}</div><div>${PILL[st][1]} · ${esc(relTime(s.when))}</div>`);
      m.bindTooltip(titleOf(s));
      m.on('click', () => highlight(s.id));
      markers.set(s.id, m);
      pts.push(s.coords);
    }
    if (pts.length) works.forEach((w) => pts.push(...w.latlngs));
    if (pts.length && !map.userMoved) {
      const wide = isWide(); // mobile: keep markers clear of the chips and the peeking sheet
      map.fitBounds(pts, { paddingTopLeft: wide ? [60, 60] : [40, 70], paddingBottomRight: wide ? [60, 60] : [40, 100], maxZoom: 15 });
    }
  }
  function setCamLayer(on) {
    prefs.cams = on; store.set('pref:cams', on);
    syncToggles();
    if (on && !camsDrawn && cams.length) {
      camsDrawn = true;
      const color = cssVar('--cam');
      for (const c of cams) {
        map.marker('cams', [c.lat, c.lng], { r: 5, fill: color, stroke: color, strokeWidth: 2, fillOpacity: 0.6 })
          .bindTooltip(c.name)
          .bindPopup(() => `<div class="pop-t">📷 ${esc(c.name)}</div><img class="pop-img" src="${CAM_IMG(c.id)}" alt="Traffic camera at ${esc(c.name)}"><a href="#cam/${c.id}">Open larger →</a>`);
      }
    }
    map.setLayerVisible('cams', on);
  }
  function flyTo(coords, zoom = 16) { map.userMoved = true; map.flyTo(coords, zoom); }

  // ───────── Active works (confirmed removals) ─────────
  const fmtDay = (ymd) => (ymd ? new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto', weekday: 'short', month: 'short', day: 'numeric' }).format(torontoToDate(ymd, '12:00')) : '');
  const todayToronto = () => toLocalInput(new Date()).slice(0, 10);
  async function loadWorks() {
    const today = todayToronto();
    const placed = await Promise.all((C.ACTIVE_WORKS || []).map(async (w, i) => {
      if (w.end && w.end < today) return null;
      const latlngs = await VectorMap.streetBetween(w.street, w.from, w.to).catch(() => null);
      if (!latlngs) { console.warn('ACTIVE_WORKS: could not find', `${w.street} between ${w.from} and ${w.to}`); return null; }
      return { ...w, id: `works-${i + 1}`, title: w.title || `${w.street}: ${w.from} to ${w.to}`, latlngs };
    }));
    works = placed.filter(Boolean);
    map.clearLayer('works');
    for (const w of works) {
      const src = safeUrl(w.source);
      w.line = map.polyline('works', w.latlngs, { className: 'vm-works' })
        .bindTooltip(`🚧 ${w.title}`)
        .bindPopup(() => `<div class="pop-t">🚧 Removal underway</div><div>${esc(w.title)}</div>${w.start ? `<div class="small muted">Since ${esc(fmtDay(w.start))}</div>` : ''}${src ? `<a href="${esc(src)}" target="_blank" rel="noopener">Source ↗</a>` : ''}`)
        .on('click', () => highlight(w.id));
    }
    renderSheet();
    applyFocus();
  }
  function worksCard(w) {
    const src = safeUrl(w.source);
    return `
      <article class="card item works" data-id="${esc(w.id)}">
        <div class="i-top"><div><span class="pill pill-works">🚧 Removal underway</span><div class="i-title">${esc(w.title)}</div></div>${w.start ? `<span class="small muted">since ${esc(fmtDay(w.start))}</span>` : ''}</div>
        ${w.details ? `<p class="small">${esc(w.details)}</p>` : ''}
        <div class="i-actions">
          <button class="btn btn-ghost btn-sm" data-fly="${esc(w.id)}">📍 Map</button>
          <button class="btn btn-ghost btn-sm" data-share="map" data-id="${esc(w.id)}">Share</button>
          ${src ? `<a class="btn btn-ghost btn-sm" href="${esc(src)}" target="_blank" rel="noopener">Source ↗</a>` : ''}
        </div>
      </article>`;
  }
  const findAny = (id) => items.find((x) => x.id === id) || works.find((w) => w.id === id);
  const overlayFor = (id) => markers.get(id) || works.find((w) => w.id === id)?.line;
  function focusOnMap(x) {
    toggleSheet(false);
    if (x.latlngs) { // works: show the whole stretch
      map.userMoved = true;
      const wide = isWide();
      map.fitBounds(x.latlngs, { paddingTopLeft: wide ? [80, 80] : [40, 90], paddingBottomRight: wide ? [80, 80] : [40, 120], maxZoom: 16 });
      setTimeout(() => x.line.openPopup(), 150);
    } else if (x.coords) {
      flyTo(x.coords);
      setTimeout(() => markers.get(x.id)?.openPopup(), 700);
    }
  }

  // ───────── Map sheet (sightings list) ─────────
  function sightingCard(s) {
    const st = statusOf(s);
    const m = s.media;
    const imgs = m.images.slice(0, 4).map((i) => `<a href="${esc(safeUrl(i.full) || s.url)}" target="_blank" rel="noopener"><img src="${esc(i.thumb)}" alt="${esc(i.alt || 'Photo')}" loading="lazy"></a>`).join('');
    const vids = m.videos.map((v) => (v.thumb ? `<a class="play" href="${esc(v.url)}" target="_blank" rel="noopener"><img src="${esc(v.thumb)}" alt="Video" loading="lazy"></a>` : '')).join('');
    const links = m.links.slice(0, 2).map((l) => `<a class="small" href="${esc(l.uri)}" target="_blank" rel="noopener">🔗 ${esc(l.title || l.uri.replace(/^https?:\/\/(www\.)?/, '').slice(0, 50))}</a>`).join('');
    return `
      <article class="card item ${st}" data-id="${esc(s.id)}">
        <div class="i-top"><div>${pill(st)}<div class="i-title">${esc(titleOf(s))}</div></div><span class="small muted">${esc(relTime(s.when))}</span></div>
        <div class="i-meta">
          ${s.what ? `<span><b>${esc(s.what)}</b></span>` : ''}
          ${s.heading ? `<span>➡ <b>${esc(s.heading)}</b></span>` : ''}
          <span>${esc(fmtDate(s.when))}</span>
          ${s.approx ? '<span>📍 approx.</span>' : !s.coords ? '<span>📍 not mapped</span>' : ''}
        </div>
        ${imgs || vids ? `<div class="i-media">${imgs}${vids}</div>` : ''}
        ${links}
        ${s.notes.map((n) => `<div class="i-note"><b>@${esc(n.by)}:</b> ${esc(n.text)}</div>`).join('')}
        <div class="i-by">${s.verified ? `Verified by ${s.verifiedBy.map((h) => `@${esc(h)}`).join(', ')}` : `Unverified · posted by @${esc(s.author.handle)}`}</div>
        <div class="i-actions">
          ${s.coords ? `<button class="btn btn-ghost btn-sm" data-fly="${esc(s.id)}">📍 Map</button>` : ''}
          <button class="btn btn-ghost btn-sm" data-share="map" data-id="${esc(s.id)}">Share</button>
          <a class="btn btn-ghost btn-sm" href="${esc(s.url)}" target="_blank" rel="noopener">Post ↗</a>
        </div>
      </article>`;
  }
  function renderSheet() {
    const order = { active: 0, upcoming: 1, pending: 2, cleared: 3 };
    const list = items.filter(visible)
      .sort((a, b) => order[statusOf(a)] - order[statusOf(b)] || (statusOf(a) === 'upcoming' ? a.when - b.when : b.when - a.when));
    const verified = items.filter((s) => ['active', 'upcoming'].includes(statusOf(s))).length;
    const pending = items.filter((s) => statusOf(s) === 'pending').length;
    let summary;
    if (works.length) { // keep it to one line on phones
      summary = `🚧 ${works.length} removal${works.length > 1 ? 's' : ''} underway · ${verified ? `${verified} verified` : 'no crew reports'}${pending ? ` · ${pending} unverified` : ''}`;
    } else {
      summary = verified
        ? `${verified} verified crew location${verified > 1 ? 's' : ''}${pending ? ` · ${pending} unverified` : ''}`
        : pending ? `No verified crews · ${pending} unverified` : 'No crews reported right now';
    }
    $('#sheet-summary').textContent = summary;
    const empty = !list.length ? `<div class="empty">No ${prefs.pending ? '' : 'verified '}crew reports right now.<br>Seen a crew? Tap <b>＋ Report crew</b>.${!prefs.pending && pending ? `<br><button class="btn btn-ghost btn-sm" data-show-pending style="margin-top:8px">Show ${pending} unverified</button>` : ''}</div>` : '';
    $('#sightings').innerHTML = works.map(worksCard).join('') + empty + list.map(sightingCard).join('');
  }
  function highlight(id) {
    $$('.focused').forEach((e) => e.classList.remove('focused'));
    const el = document.querySelector(`[data-id="${CSS.escape(id)}"]`);
    if (!el) return;
    el.classList.add('focused');
    const list = el.closest('#sightings');
    // Scroll only the list itself: scrollIntoView would also shift the clipped map panel on phones.
    if (list) list.scrollTo({ top: el.offsetTop - list.offsetTop - 8, behavior: 'smooth' });
    else el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
  function toggleSheet(open) {
    const sh = $('#sheet');
    const o = open ?? !sh.classList.contains('open');
    sh.classList.toggle('open', o);
    $('#sheet-toggle').setAttribute('aria-expanded', o);
  }

  // ───────── Traffic cameras ─────────
  async function loadCams() {
    try {
      const d = await (await fetch('cameras.json')).json();
      cams = d.cameras.map(([id, lat, lng, name]) => ({ id, lat, lng, name }));
    } catch (e) { console.warn('cameras.json failed', e); }
  }
  function refreshCamImages() {
    const big = $('#cam-img');
    if ($('#cam-dialog').open && big.dataset.id) { big.src = CAM_IMG(big.dataset.id); $('#cam-time').textContent = `Refreshed ${fmtTime(new Date())}`; }
  }
  function openCam(id) {
    const c = cams.find((x) => String(x.id) === String(id));
    if (!c) return;
    $('#cam-title').textContent = `📷 ${c.name}`;
    const img = $('#cam-img');
    img.dataset.id = c.id; img.src = CAM_IMG(c.id); img.alt = `Traffic camera at ${c.name}`;
    $('#cam-time').textContent = `Refreshed ${fmtTime(new Date())}`;
    $('#cam-map').onclick = () => { $('#cam-dialog').close(); location.hash = 'map'; setCamLayer(true); setTimeout(() => flyTo([c.lat, c.lng], 17), 50); };
    $('#cam-share').onclick = () => share(`Traffic camera: ${c.name}`, linkTo(`cam/${c.id}`));
    if (!$('#cam-dialog').open) $('#cam-dialog').showModal();
  }

  // ───────── Info tab ─────────
  function renderTrustedSources() {
    const el = $('#mod-list');
    el.innerHTML = trustedSources.length
      ? trustedSources.map((m) => `<a class="mod" href="https://bsky.app/profile/${esc(m.handle)}" target="_blank" rel="noopener">${m.avatar ? `<img src="${esc(m.avatar)}" alt="">` : '<i></i>'}@${esc(m.handle)}</a>`).join('')
      : '<span class="muted small">No trusted sources set up yet.</span>';
  }

  // ───────── Tabs & deep links ─────────
  let currentTab = 'map';
  let pendingFocus = null;
  function route() {
    const [tab, ...rest] = location.hash.slice(1).split('/');
    const id = rest.length ? decodeURIComponent(rest.join('/')) : null;
    if (tab === 'cam') { showTab('map'); if (id) openCam(id); return; }
    showTab(tab === 'info' ? 'info' : 'map');
    if (currentTab === 'info') { // #info/<section-id> scrolls to that heading
      pendingFocus = null;
      if (id) requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ block: 'start' }));
      return;
    }
    pendingFocus = id ? { tab: currentTab, id } : null;
    applyFocus();
  }
  function showTab(tab) {
    currentTab = tab;
    for (const t of ['map', 'info']) {
      $(`#panel-${t}`).hidden = t !== tab;
      $(`#tab-${t}`).setAttribute('aria-selected', t === tab);
    }
    if (tab === 'map') requestAnimationFrame(() => map.invalidateSize());
  }
  function applyFocus() {
    if (!pendingFocus) return;
    const s = findAny(pendingFocus.id);
    if (!s) return; // data not loaded yet — retried after refresh
    const { tab } = pendingFocus;
    pendingFocus = null;
    if (tab === 'map') {
      focusOnMap(s);
      highlight(s.id);
    }
  }

  // ───────── Composers (post to Bluesky) ─────────
  const graphemes = (s) => (window.Intl?.Segmenter ? [...new Intl.Segmenter().segment(s)].length : [...s].length);
  function buildReport() {
    const v = (id) => $(id).value.trim();
    const lines = [`🚧 ${v('#r-what')} #${TAG}`, `Where: ${v('#r-where') || '…'}`];
    if (v('#r-heading')) lines.push(`Heading: ${v('#r-heading')}`);
    lines.push(`When: ${v('#r-when').replace('T', ' ') || '…'}`);
    if (pin) lines.push(`GPS: ${pin[0].toFixed(5)},${pin[1].toFixed(5)}`);
    if (v('#r-video')) lines.push(v('#r-video'));
    return lines.join('\n');
  }
  const previews = { 'r-preview': buildReport };
  function updatePreviews() { $('#r-preview').value = buildReport(); }
  function postToBluesky(text) {
    if (graphemes(text) > 300) { toast('Too long for Bluesky (300 characters)'); return; }
    window.open(`https://bsky.app/intent/compose?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
  }
  function locate(onDone, readout) {
    if (!navigator.geolocation) { readout.textContent = 'Location not supported'; return; }
    readout.textContent = 'Locating…';
    navigator.geolocation.getCurrentPosition(
      (p) => onDone([p.coords.latitude, p.coords.longitude]),
      () => { readout.textContent = 'Location unavailable'; },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }
  function setPin(ll) {
    pin = ll;
    if (pinMarker) pinMarker.setLatLng(ll);
    else pinMarker = pinMap.marker('pin', ll, { shape: 'pin', fill: cssVar('--crew'), title: 'Report location' });
    $('#pin-readout').textContent = `📍 ${ll[0].toFixed(5)}, ${ll[1].toFixed(5)}`;
    updatePreviews();
  }
  function openReport() {
    $('#r-when').value = toLocalInput(new Date());
    $('#report-dialog').showModal();
    if (!pinMap) {
      pinMap = new VectorMap($('#pin-map'), { center: map.getCenter(), zoom: Math.max(map.getZoom(), 14), label: 'Tap to place the report location' });
      pinMap.on('click', (e) => setPin(e.latlng));
    }
    setTimeout(() => pinMap.invalidateSize(), 50);
    updatePreviews();
  }

  // ───────── Demo data (?demo) ─────────
  function demoItems() {
    const now = Date.now();
    const base = { author: { handle: 'demo.bsky.social' }, url: 'https://bsky.app', media: { images: [], videos: [], links: [] }, notes: [], cleared: false, approx: false, verifiedBy: [], verified: false, stream: null, kind: 'sighting' };
    const mk = (o) => ({ ...base, created: o.when || new Date(now - 20 * 60e3), ...o });
    const mod = ['demo-source.bsky.social'];
    return [
      mk({ id: 'demo-1', where: 'Bloor St W & Islington Ave', what: 'Crew removing lane', heading: 'East toward Kipling', when: new Date(now - 35 * 60e3), coords: [43.64480, -79.52320], verified: true, verifiedBy: mod, text: '', notes: [{ by: mod[0], text: 'Confirmed with three photos. Two trucks and a skid steer.' }] }),
      mk({ id: 'demo-2', where: 'Bloor St W & Spadina Ave', what: 'Posted notice of upcoming work', when: new Date(now + 20 * 3600e3), coords: [43.66651, -79.40384], verified: true, verifiedBy: mod, text: '' }),
      mk({ id: 'demo-3', where: 'University Ave & Dundas St W', what: 'Crew/equipment staging', when: new Date(now - 10 * 60e3), coords: [43.65500, -79.38870], text: '' }),
    ];
  }

  // ───────── Refresh loop ─────────
  let loading = false;
  async function refresh() {
    if (loading) return;
    loading = true;
    try {
      if (DEMO) items = demoItems();
      else {
        const { list, searchFailed } = await loadItems(trustedSources);
        items = list.filter((s) => s.kind !== 'live'); // livestream posts: feature parked on the feature/live-tab branch
        if (searchFailed) toast("Couldn't reach Bluesky search");
      }
      renderAll();
      applyFocus();
      geocodeMissing();
    } catch (e) {
      console.error(e);
      $('#sheet-summary').textContent = "Couldn't load reports. Retrying soon.";
    } finally { loading = false; }
  }
  function renderAll() {
    renderSheet();
    renderMarkers();
  }
  let geocoding = false;
  async function geocodeMissing() {
    if (geocoding) return;
    geocoding = true;
    for (const s of items.filter((x) => !x.coords && x.where && visible(x)).slice(0, 15)) {
      const g = await geocode(s.where);
      if (g) { s.coords = g.coords; s.approx = g.approx; renderAll(); }
    }
    geocoding = false;
    applyFocus();
  }
  function syncToggles() { $$('[data-toggle]').forEach((b) => b.setAttribute('aria-pressed', !!prefs[b.dataset.toggle])); }
  function setPending(on) {
    prefs.pending = on; store.set('pref:pending', on);
    syncToggles();
    renderAll();
    geocodeMissing();
  }

  // ───────── Wiring ─────────
  function wire() {
    $$('[data-site-name]').forEach((e) => { e.textContent = C.SITE_NAME; });
    document.title = C.SITE_NAME;
    $$('[data-tag-link]').forEach((a) => { a.textContent = `#${TAG}`; a.href = `https://bsky.app/hashtag/${encodeURIComponent(TAG)}`; a.target = '_blank'; a.rel = 'noopener'; });
    syncToggles();

    $('#share-site').addEventListener('click', () => share(C.SITE_NAME, linkTo(currentTab), 'Where are the bike lane removal crews in Toronto? Verified live map, traffic cameras and know-your-rights.'));
    $('#sheet-toggle').addEventListener('click', () => { if (!isWide()) toggleSheet(); });

    document.addEventListener('click', (e) => {
      const t = e.target;
      const fly = t.closest('[data-fly]');
      if (fly) { const s = findAny(fly.dataset.fly); if (s) focusOnMap(s); return; }
      const sh = t.closest('[data-share]');
      if (sh) {
        const s = findAny(sh.dataset.id);
        if (s) share(s.latlngs ? `🚧 Bike lane removal underway: ${s.title}` : `Bike lane crew: ${titleOf(s)}`, linkTo(`${sh.dataset.share}/${encodeURIComponent(s.id)}`));
        return;
      }
      const tg = t.closest('[data-toggle]'); if (tg) { if (tg.dataset.toggle === 'cams') setCamLayer(!prefs.cams); else setPending(!prefs.pending); return; }
      if (t.closest('[data-action="report"]')) { openReport(); return; }
      if (t.closest('[data-show-pending]')) { setPending(true); return; }
      const cp = t.closest('[data-copy]');
      if (cp) { const text = previews[cp.dataset.copy](); navigator.clipboard?.writeText(text).then(() => toast('Copied'), () => toast('Copy failed')); return; }
      const tip = t.closest('[data-tip]');
      if (tip) tip.href = `mailto:${C.TIPS_EMAIL}?subject=${encodeURIComponent('Bike Lane Watch tip')}&body=${encodeURIComponent(`${previews[tip.dataset.tip]()}\n\n(Attach photos or video.)`)}`;
      const close = t.closest('[data-close]'); if (close) close.closest('dialog')?.close();
    });
    $$('dialog').forEach((d) => d.addEventListener('click', (e) => { if (e.target === d) d.close(); }));
    $('#cam-dialog').addEventListener('close', () => { if (location.hash.startsWith('#cam/')) history.replaceState(null, '', '#map'); });
    if (C.TIPS_EMAIL) $$('[data-tip]').forEach((a) => { a.hidden = false; });

    $$('#report-form input, #report-form select').forEach((el) => el.addEventListener('input', updatePreviews));
    $('#report-form').addEventListener('submit', (e) => { e.preventDefault(); postToBluesky(buildReport()); });
    $('#use-location').addEventListener('click', () => locate((ll) => { setPin(ll); pinMap.flyTo(ll, 17); }, $('#pin-readout')));

    const list = $('#sightings');
    list.addEventListener('mouseover', (e) => { const c = e.target.closest('[data-id]'); if (c) overlayFor(c.dataset.id)?.openTooltip(); });
    list.addEventListener('mouseout', (e) => { const c = e.target.closest('[data-id]'); if (c && !c.contains(e.relatedTarget)) overlayFor(c.dataset.id)?.closeTooltip(); });
    list.addEventListener('click', (e) => {
      if (!isWide() || e.target.closest('a, button, summary')) return;
      const c = e.target.closest('[data-id]');
      const s = c && findAny(c.dataset.id);
      if (s) { highlight(s.id); focusOnMap(s); }
    });

    window.addEventListener('hashchange', route);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) { refresh(); refreshCamImages(); } });
  }

  async function main() {
    if (DEMO) { // never let sample data pass for real reports
      document.body.insertAdjacentHTML('afterbegin', '<div class="demo-banner" role="alert">SAMPLE DATA: not real reports · <a href="./">Live site</a></div>');
      document.body.classList.add('is-demo');
    }
    wire();
    initMap();
    route();
    loadWorks();
    const camsReady = loadCams().then(() => { if (prefs.cams) setCamLayer(true); if (location.hash.startsWith('#cam/')) route(); });
    trustedSources = DEMO ? [{ handle: 'demo-source.bsky.social' }] : await resolveTrustedSources();
    renderTrustedSources();
    await refresh();
    await camsReady;
    setInterval(() => { if (!document.hidden) refresh(); }, C.REFRESH_SECONDS * 1000);
    setInterval(() => { if (!document.hidden && $('#cam-dialog').open) refreshCamImages(); }, 60000);
  }

  main();
})();
