/* VectorMap — ported unchanged from v1's site/basemap.js, apart from being an ES module.
 * Only <MapView> (MapView.tsx) uses it; vector-map.d.ts types the parts it uses. The planned map
 * rework replaces this file and keeps MapView's props. Not linted or formatted, to keep it
 * comparable with v1.
 *
 * A small SVG map for the self-hosted Toronto basemap (map/core.json + map/streets.json).
 * No tiles and no third-party map servers: the whole city is ~250 KB, downloaded once and cached.
 *
 *   const map = new VectorMap(el, { center: [lat, lng], zoom: 13, locate: true });
 *   map.marker('layer', [lat, lng], { r: 10, fill: '#e8501a' }).bindPopup(html).bindTooltip(text).on('click', fn);
 *   map.flyTo([lat, lng], 16); map.fitBounds([[lat, lng], …], { padding: [40, 40] }); map.on('click', ({ latlng }) => …);
 *   await VectorMap.findIntersection('Bloor St W', 'Spadina');   // offline intersection geocoding
 *
 * Zoom numbers match web-map conventions (16 ≈ street level) so callers can think in familiar units.
 */
  const NS = 'http://www.w3.org/2000/svg';
  const MPP_Z0 = 156543.03392 * Math.cos((43.7 * Math.PI) / 180); // metres/pixel at zoom 0, Toronto latitude
  const CELL = 500;                                                 // spatial chunk size in map units (2 km)
  const ORDER = ['r', 'rail', 'l', 'c', 'm', 'a', 'x', 'bt', 'b', 'tg', 't'];
  // Labels: spacing between repeats (map units) and the coarsest metres-per-pixel they appear at.
  const LABEL = { x: { rank: 0, every: 500, mpp: 30 }, a: { rank: 1, every: 180, mpp: 22 }, m: { rank: 2, every: 160, mpp: 12 }, c: { rank: 3, every: 150, mpp: 6 }, l: { rank: 4, every: 150, mpp: 3.2 } };
  // City abbreviations that read oddly on a map label
  const displayName = (n) => n.replace(/^F G Gardiner Xy/, 'Gardiner Expy').replace(/^Don Valley Pkwy/, 'DVP').replace(/\bXy\b/, 'Expy');
  const REDUCED = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const mk = (tag, attrs = {}, parent) => {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  };

  // ───────── Shared data: loaded once, drawn by every map instance ─────────
  const store = {
    proj: { q: 4, lat0: 43.7, lng0: -79.4, kx: 111320 * Math.cos((43.7 * Math.PI) / 180), ky: 110540 },
    bbox: null, parts: [], lines: [], labels: null, index: null, subs: new Set(), ready: null, streets: null,
  };
  const project = (lat, lng) => [((lng - store.proj.lng0) * store.proj.kx) / store.proj.q, ((store.proj.lat0 - lat) * store.proj.ky) / store.proj.q];
  const unproject = (x, y) => [store.proj.lat0 - (y * store.proj.q) / store.proj.ky, store.proj.lng0 + (x * store.proj.q) / store.proj.kx];
  store.bbox = [...project(43.86, -79.64), ...project(43.58, -79.11)];

  function decode(flat, start) {
    let x = flat[start]; let y = flat[start + 1];
    const pts = [x, y];
    let d = `M${x} ${y}l`;
    for (let i = start + 2; i < flat.length; i += 2) {
      x += flat[i]; y += flat[i + 1];
      pts.push(x, y);
      d += `${flat[i]} ${flat[i + 1]} `;
    }
    return { d, pts };
  }
  function bboxOf(p) {
    let x0 = Infinity; let y0 = Infinity; let x1 = -Infinity; let y1 = -Infinity;
    for (let i = 0; i < p.length; i += 2) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); y0 = Math.min(y0, p[i + 1]); y1 = Math.max(y1, p[i + 1]); }
    return [x0, y0, x1, y1];
  }
  function ingest(json) {
    if (json.q) store.proj = { q: json.q, lat0: json.lat0, lng0: json.lng0, kx: json.kx, ky: json.ky };
    if (json.bbox) store.bbox = json.bbox;
    const chunks = new Map();
    const add = (key, d) => { const a = chunks.get(key); if (a) a.push(d); else chunks.set(key, [d]); };
    for (const [cls, lines] of Object.entries(json.lines)) {
      for (const line of lines) {
        if (line.length < 5) continue;
        const { d, pts } = decode(line, 1);
        const cell = `${Math.floor(pts[0] / CELL)},${Math.floor(pts[1] / CELL)}`;
        add(`${cls}|${cell}`, d);
        if (cls === 't') add(`tg|${cell}`, d);
        if (line[0] >= 0) store.lines.push({ cls, name: json.names[line[0]], pts, bbox: bboxOf(pts) });
      }
    }
    const part = { chunks: [...chunks].map(([k, arr]) => [k.split('|')[0], arr.join('')]), water: null };
    if (json.water) {
      const ring = (f) => (f.length >= 8 ? `${decode(f, 0).d}Z` : null);
      part.water = { lake: json.water.lake.map(ring).filter(Boolean), islands: json.water.islands.map(ring).filter(Boolean), shore: json.water.shore.filter((f) => f.length >= 4).map((f) => decode(f, 0).d) };
    }
    store.parts.push(part);
    store.labels = null;
    store.index = null;
    store.subs.forEach((fn) => fn(part));
  }

  function labelCandidates() {
    if (store.labels) return store.labels;
    const out = [];
    for (const ln of store.lines) {
      const cfg = LABEL[ln.cls];
      if (!cfg) continue;
      const p = ln.pts;
      const segs = [];
      let total = 0;
      for (let i = 2; i < p.length; i += 2) { const L = Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]); segs.push(L); total += L; }
      if (total < 25) continue;
      const n = Math.max(1, Math.floor(total / cfg.every));
      for (let k = 0; k < n; k++) {
        const target = (total * (k + 0.5)) / n;
        let acc = 0;
        for (let i = 0; i < segs.length; i++) {
          if (acc + segs[i] >= target) {
            const t = segs[i] ? (target - acc) / segs[i] : 0;
            const dx = p[2 * i + 2] - p[2 * i]; const dy = p[2 * i + 3] - p[2 * i + 1];
            let ang = (Math.atan2(dy, dx) * 180) / Math.PI;
            if (ang > 90) ang -= 180; else if (ang < -90) ang += 180;
            out.push({ x: p[2 * i] + t * dx, y: p[2 * i + 1] + t * dy, ang, name: ln.name, rank: cfg.rank, mpp: cfg.mpp, len: total });
            break;
          }
          acc += segs[i];
        }
      }
    }
    out.sort((a, b) => a.rank - b.rank || b.len - a.len);
    return (store.labels = out);
  }

  // ───────── Offline intersection geocoding ─────────
  const ABBR = { street: 'st', avenue: 'ave', av: 'ave', road: 'rd', boulevard: 'blvd', drive: 'dr', crescent: 'cres', place: 'pl', court: 'crt', ct: 'crt', parkway: 'pkwy', lane: 'ln', square: 'sq', gardens: 'gdns', terrace: 'terr', circle: 'circ', highway: 'hwy', trail: 'trl', west: 'w', east: 'e', north: 'n', south: 's' };
  const norm = (s) => s.toLowerCase().replace(/[.,'’]/g, '').replace(/\s+/g, ' ').trim().split(' ').map((w) => ABBR[w] || w).join(' ');
  function streetsNamed(q) {
    if (!store.index) {
      store.index = new Map();
      for (const ln of store.lines) { const k = norm(ln.name); const a = store.index.get(k); if (a) a.push(ln); else store.index.set(k, [ln]); }
    }
    const key = norm(q);
    if (!key) return [];
    const out = [...(store.index.get(key) || [])]; // exact name first, then e.g. "Spadina" → Spadina Ave, Spadina Rd
    for (const [k, lines] of store.index) if (k.startsWith(`${key} `)) out.push(...lines);
    return out;
  }
  function segIntersect(ax, ay, bx, by, cx, cy, dx, dy) {
    const r1 = bx - ax; const r2 = by - ay; const s1 = dx - cx; const s2 = dy - cy;
    const den = r1 * s2 - r2 * s1;
    if (!den) return null;
    const t = ((cx - ax) * s2 - (cy - ay) * s1) / den;
    const u = ((cx - ax) * r2 - (cy - ay) * r1) / den;
    return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? [ax + t * r1, ay + t * r2] : null;
  }
  function nearestOnSeg(px, py, ax, ay, bx, by) {
    const dx = bx - ax; const dy = by - ay; const L = dx * dx + dy * dy;
    const t = L ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / L)) : 0;
    return [ax + t * dx, ay + t * dy];
  }
  async function findIntersection(a, b) {
    await store.ready;
    await store.streets?.catch(() => {});
    const A = streetsNamed(a); const B = streetsNamed(b);
    if (!A.length || !B.length) return null;
    let best = null; let bestD = 15; // fallback: nearest approach within 60 m
    for (const la of A) {
      for (const lb of B) {
        if (la.bbox[0] > lb.bbox[2] + 15 || lb.bbox[0] > la.bbox[2] + 15 || la.bbox[1] > lb.bbox[3] + 15 || lb.bbox[1] > la.bbox[3] + 15) continue;
        const p = la.pts; const q = lb.pts;
        for (let i = 2; i < p.length; i += 2) {
          for (let j = 2; j < q.length; j += 2) {
            const hit = segIntersect(p[i - 2], p[i - 1], p[i], p[i + 1], q[j - 2], q[j - 1], q[j], q[j + 1]);
            if (hit) return unproject(hit[0], hit[1]);
            // T-junctions: one street ends at (or just short of) the other after simplification
            const probes = [[p[i], p[i + 1], q[j - 2], q[j - 1], q[j], q[j + 1]], [q[j], q[j + 1], p[i - 2], p[i - 1], p[i], p[i + 1]]];
            if (i === 2) probes.push([p[0], p[1], q[j - 2], q[j - 1], q[j], q[j + 1]]); // first vertices too
            if (j === 2) probes.push([q[0], q[1], p[i - 2], p[i - 1], p[i], p[i + 1]]);
            for (const [px, py, ax, ay, bx, by] of probes) {
              const [nx, ny] = nearestOnSeg(px, py, ax, ay, bx, by);
              const d = Math.hypot(px - nx, py - ny);
              if (d < bestD) { bestD = d; best = [nx, ny]; }
            }
          }
        }
      }
    }
    return best ? unproject(best[0], best[1]) : null;
  }

  function nearestOnLine(p, px, py) {
    let best = { d: Infinity, i: 0, t: 0, pt: [p[0], p[1]] };
    for (let i = 0; i + 3 < p.length; i += 2) {
      const ax = p[i]; const ay = p[i + 1]; const bx = p[i + 2]; const by = p[i + 3];
      const dx = bx - ax; const dy = by - ay; const L = dx * dx + dy * dy;
      const t = L ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / L)) : 0;
      const x = ax + t * dx; const y = ay + t * dy; const d = Math.hypot(px - x, py - y);
      if (d < best.d) best = { d, i: i / 2, t, pt: [x, y] };
    }
    return best;
  }
  /** Points along `street` from its crossing with `from` to its crossing with `to`, as [lat, lng] pairs. */
  async function streetBetween(street, from, to) {
    const A = await findIntersection(street, from);
    const B = await findIntersection(street, to);
    if (!A || !B) return null;
    const pa = project(A[0], A[1]); const pb = project(B[0], B[1]);
    let best = null;
    for (const ln of streetsNamed(street)) {
      const na = nearestOnLine(ln.pts, pa[0], pa[1]); const nb = nearestOnLine(ln.pts, pb[0], pb[1]);
      if (!best || na.d + nb.d < best.score) best = { ln, na, nb, score: na.d + nb.d };
    }
    if (!best || best.score > 30) return [A, B]; // street is split oddly: fall back to a straight line
    let { na, nb } = best; let flip = false;
    if (na.i > nb.i || (na.i === nb.i && na.t > nb.t)) { [na, nb] = [nb, na]; flip = true; }
    const p = best.ln.pts; const out = [na.pt];
    for (let k = na.i + 1; k <= nb.i; k++) out.push([p[2 * k], p[2 * k + 1]]);
    out.push(nb.pt);
    if (flip) out.reverse();
    return out.map(([x, y]) => unproject(x, y));
  }

  // ───────── Markers ─────────
  class Marker {
    constructor(map, layer, latlng, o) {
      Object.assign(this, { map, layer, o, handlers: {}, popup: null, tip: null });
      this.el = mk('g', { class: `vm-mk${o.className ? ` ${o.className}` : ''}` }, layer.g);
      if (o.shape === 'pin') {
        mk('path', { d: 'M0 0C-2-6-11-12-11-21a11 11 0 1 1 22 0c0 9-9 15-11 21z', style: `fill:${o.fill || '#e8501a'};stroke:#fff;stroke-width:2` }, this.el);
        mk('circle', { cy: -21, r: 4, fill: '#fff' }, this.el);
      } else if (o.shape === 'me') {
        mk('circle', { r: 18, style: 'fill:#3b82f6;opacity:.18' }, this.el);
        mk('circle', { r: 7, style: 'fill:#3b82f6;stroke:#fff;stroke-width:3' }, this.el);
      } else {
        const r = o.r || 8;
        mk('circle', { r: Math.max(r + 6, 14), fill: 'transparent' }, this.el); // generous tap target
        mk('circle', {
          r,
          style: `fill:${o.fill || '#e8501a'};fill-opacity:${o.fillOpacity ?? 0.85};stroke:${o.stroke || o.fill || '#e8501a'};stroke-width:${o.strokeWidth ?? 2}${o.dash ? `;stroke-dasharray:${o.dash}` : ''}`,
        }, this.el);
      }
      if (o.title) mk('title', {}, this.el).textContent = o.title;
      map.byEl.set(this.el, this);
      this.setLatLng(latlng);
    }
    setLatLng(ll) {
      this.latlng = ll;
      [this.x, this.y] = project(ll[0], ll[1]);
      this.el.setAttribute('transform', `translate(${this.x} ${this.y}) scale(${1 / this.map.s})`);
      if (this.map.pop?.m === this || this.map.tipM === this) this.map.positionOverlays();
      return this;
    }
    getLatLng() { return this.latlng; }
    bindPopup(c) { this.popup = c; return this; }
    bindTooltip(t) { this.tip = t; return this; }
    openPopup() { this.map.openPopup(this); return this; }
    closePopup() { if (this.map.pop?.m === this) this.map.closePopup(); return this; }
    openTooltip() { this.map.showTip(this); return this; }
    closeTooltip() { if (this.map.tipM === this) this.map.hideTip(); return this; }
    on(ev, fn) { (this.handlers[ev] ||= []).push(fn); return this; }
    fire(ev) { (this.handlers[ev] || []).forEach((fn) => fn(this)); }
    remove() {
      this.closePopup(); this.closeTooltip();
      this.el.remove(); this.layer.markers.delete(this); this.map.markers.delete(this);
    }
  }

  class Line {
    constructor(map, layer, latlngs, o) {
      Object.assign(this, { map, layer, o: { r: 4, ...o }, handlers: {}, popup: null, tip: null, latlngs });
      const pts = latlngs.map((ll) => project(ll[0], ll[1]));
      this.pts = pts;
      const d = `M${pts.map((q) => `${q[0].toFixed(1)} ${q[1].toFixed(1)}`).join('L')}`;
      this.el = mk('g', { class: `vm-mk vm-line${o.className ? ` ${o.className}` : ''}` }, layer.g);
      mk('path', { class: 'hit', d }, this.el);
      mk('path', { class: 'casing', d }, this.el);
      mk('path', { class: 'main', d }, this.el);
      if (o.title) mk('title', {}, this.el).textContent = o.title;
      // popups anchor at the halfway point along the line
      const seg = []; let total = 0;
      for (let i = 1; i < pts.length; i++) { const L = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); seg.push(L); total += L; }
      let acc = 0; [this.x, this.y] = pts[0];
      for (let i = 0; i < seg.length; i++) {
        if (acc + seg[i] >= total / 2) { const t = seg[i] ? (total / 2 - acc) / seg[i] : 0; this.x = pts[i][0] + t * (pts[i + 1][0] - pts[i][0]); this.y = pts[i][1] + t * (pts[i + 1][1] - pts[i][1]); break; }
        acc += seg[i];
      }
      this.latlng = unproject(this.x, this.y);
      map.byEl.set(this.el, this);
    }
  }
  for (const k of ['getLatLng', 'bindPopup', 'bindTooltip', 'openPopup', 'closePopup', 'openTooltip', 'closeTooltip', 'on', 'fire']) Line.prototype[k] = Marker.prototype[k];
  Line.prototype.remove = function remove() { this.closePopup(); this.closeTooltip(); this.el.remove(); this.layer.markers.delete(this); };

  // ───────── Map ─────────
  class VectorMap {
    constructor(el, opts = {}) {
      this.el = el;
      this.opts = opts;
      this.handlers = {};
      this.layers = new Map();
      this.markers = new Set();
      this.byEl = new WeakMap();
      this.pointers = new Map();
      this.W = 0; this.H = 0; this.s = 0.05; this.cx = 0; this.cy = 0; this.zb = -1; this.lastS = 0;
      this.userMoved = false;
      el.classList.add('vmap');
      el.tabIndex = 0;
      el.setAttribute('role', 'application');
      el.setAttribute('aria-label', opts.label || 'Map');

      this.svg = mk('svg', {}, el);
      this.world = mk('g', {}, this.svg);
      this.gWater = mk('g', { class: 'vm-water' }, this.world);
      this.gRoads = mk('g', { class: 'vm-roads' }, this.world);
      this.roadG = Object.fromEntries(ORDER.map((c) => [c, mk('g', { class: `g-${c}` }, this.gRoads)]));
      this.gLabels = mk('g', { class: 'vm-labels' }, this.world);
      this.gOverlay = mk('g', { class: 'vm-overlay' }, this.world);

      el.insertAdjacentHTML('beforeend', `
        <div class="vm-pop" hidden></div><div class="vm-tip" hidden></div>
        <div class="vm-ctrl"><button type="button" data-vz="1" aria-label="Zoom in">+</button><button type="button" data-vz="-1" aria-label="Zoom out">−</button>${opts.locate ? '<button type="button" data-vlocate aria-label="Show my location" title="Show my location (stays on your device)">◎</button>' : ''}</div>
        <a class="vm-attr" href="https://open.toronto.ca/open-data-license/" target="_blank" rel="noopener">Map data © City of Toronto</a>`);
      this.popEl = el.querySelector('.vm-pop');
      this.tipEl = el.querySelector('.vm-tip');

      if (opts.center) [this.cx, this.cy] = project(opts.center[0], opts.center[1]);
      this.initialZoom = opts.zoom ?? 12;

      const onPart = (part) => this.addPart(part);
      store.parts.forEach(onPart);
      store.subs.add(onPart);

      this.bind();
      new ResizeObserver(() => this.resize()).observe(el);
      this.resize();
    }

    // ── data → DOM
    addPart(part) {
      if (part.water) {
        part.water.lake.forEach((d) => mk('path', { class: 'lake', d }, this.gWater));
        part.water.shore.forEach((d) => mk('path', { class: 'shore', d }, this.gWater));
        part.water.islands.forEach((d) => mk('path', { class: 'island', d }, this.gWater));
      }
      const frag = {};
      for (const [cls, d] of part.chunks) {
        if (!this.roadG[cls]) continue;
        (frag[cls] ||= document.createDocumentFragment()).appendChild(mk('path', { d }));
      }
      for (const cls in frag) this.roadG[cls].appendChild(frag[cls]);
      this.scheduleLabels(0);
    }

    // ── geometry helpers
    sFromZoom(z) { return (store.proj.q * 2 ** z) / MPP_Z0; }
    zoomFromS(s) { return Math.log2((MPP_Z0 * s) / store.proj.q); }
    fitS() { const [x0, y0, x1, y1] = store.bbox; return Math.min(this.W / (x1 - x0), this.H / (y1 - y0)); }
    clampS(s) { return Math.min(this.sFromZoom(19), Math.max(this.fitS() * 0.8, s)); }
    clampCenter() {
      const [x0, y0, x1, y1] = store.bbox;
      this.cx = Math.min(x1, Math.max(x0, this.cx));
      this.cy = Math.min(y1, Math.max(y0, this.cy));
    }
    screenToWorld(clientX, clientY) {
      const r = this.el.getBoundingClientRect();
      return [this.cx + (clientX - r.left - this.W / 2) / this.s, this.cy + (clientY - r.top - this.H / 2) / this.s];
    }
    worldToScreen(x, y) { return [(x - this.cx) * this.s + this.W / 2, (y - this.cy) * this.s + this.H / 2]; }

    resize() {
      const W = this.el.clientWidth; const H = this.el.clientHeight;
      if (!W || !H) return;
      const first = !this.W;
      this.W = W; this.H = H;
      if (first) this.s = this.clampS(this.sFromZoom(this.initialZoom));
      this.s = this.clampS(this.s);
      this.lastS = 0;
      this.render();
    }

    // ── rendering
    schedule() { if (!this.raf) this.raf = requestAnimationFrame(() => this.render()); }
    render() {
      this.raf = 0;
      if (!this.W) return;
      const { s } = this;
      this.world.setAttribute('transform', `matrix(${s} 0 0 ${s} ${this.W / 2 - this.cx * s} ${this.H / 2 - this.cy * s})`);
      if (s !== this.lastS) {
        this.lastS = s;
        const inv = 1 / s;
        for (const m of this.markers) m.el.setAttribute('transform', `translate(${m.x} ${m.y}) scale(${inv})`);
        this.gLabels.setAttribute('font-size', 11.5 * inv);
        this.gLabels.setAttribute('stroke-width', 3 * inv);
        const mpp = store.proj.q / s;
        const zb = mpp >= 40 ? 0 : mpp >= 15 ? 1 : mpp >= 6 ? 2 : mpp >= 2 ? 3 : 4;
        if (zb !== this.zb) { this.svg.classList.remove(`z${this.zb}`); this.svg.classList.add(`z${zb}`); this.zb = zb; }
        this.emit('zoom');
      }
      this.positionOverlays();
      this.scheduleLabels(this.gesture ? 220 : 80);
      this.emit('move');
    }
    scheduleLabels(ms) { clearTimeout(this.labelTimer); this.labelTimer = setTimeout(() => this.layoutLabels(), ms); }
    layoutLabels() {
      if (!this.W) return;
      const { s } = this;
      const mpp = store.proj.q / s;
      const pad = 60 / s;
      const x0 = this.cx - this.W / 2 / s - pad; const x1 = this.cx + this.W / 2 / s + pad;
      const y0 = this.cy - this.H / 2 / s - pad; const y1 = this.cy + this.H / 2 / s + pad;
      const G = 64; const grid = new Map(); const byName = new Map();
      let html = ''; let n = 0;
      for (const c of labelCandidates()) {
        if (mpp > c.mpp || c.x < x0 || c.x > x1 || c.y < y0 || c.y > y1) continue;
        const [sx, sy] = this.worldToScreen(c.x, c.y);
        const prev = byName.get(c.name);
        if (prev && prev.some(([px, py]) => Math.hypot(px - sx, py - sy) < 280)) continue;
        const w = c.name.length * 6.6 + 8; const h = 14; const r = (c.ang * Math.PI) / 180;
        const bw = Math.abs(w * Math.cos(r)) + Math.abs(h * Math.sin(r)); const bh = Math.abs(w * Math.sin(r)) + Math.abs(h * Math.cos(r));
        const box = [sx - bw / 2, sy - bh / 2, sx + bw / 2, sy + bh / 2];
        const cells = [];
        let hit = false;
        for (let gx = Math.floor(box[0] / G); gx <= Math.floor(box[2] / G) && !hit; gx++) {
          for (let gy = Math.floor(box[1] / G); gy <= Math.floor(box[3] / G) && !hit; gy++) {
            const k = `${gx},${gy}`; cells.push(k);
            for (const b of grid.get(k) || []) if (b[0] < box[2] && b[2] > box[0] && b[1] < box[3] && b[3] > box[1]) { hit = true; break; }
          }
        }
        if (hit) continue;
        cells.forEach((k) => { const a = grid.get(k); if (a) a.push(box); else grid.set(k, [box]); });
        (prev || byName.set(c.name, []).get(c.name)).push([sx, sy]);
        html += `<text transform="translate(${c.x.toFixed(1)} ${c.y.toFixed(1)}) rotate(${c.ang.toFixed(0)})">${esc(displayName(c.name))}</text>`;
        if (++n >= 160) break;
      }
      this.gLabels.innerHTML = html;
    }

    // ── view changes
    setView(latlng, zoom) {
      [this.cx, this.cy] = project(latlng[0], latlng[1]);
      if (zoom != null) this.s = this.clampS(this.sFromZoom(zoom));
      this.clampCenter(); this.schedule();
      return this;
    }
    getCenter() { return unproject(this.cx, this.cy); }
    getZoom() { return this.zoomFromS(this.s); }
    invalidateSize() { this.resize(); }
    animateTo(cx, cy, s, ms = 450) {
      this.stopAnim();
      s = this.clampS(s);
      if (REDUCED || !this.W) { Object.assign(this, { cx, cy, s }); this.clampCenter(); this.schedule(); return; }
      const from = { cx: this.cx, cy: this.cy, ls: Math.log(this.s) };
      const t0 = performance.now();
      const step = (now) => {
        const t = Math.min(1, (now - t0) / ms);
        const e = t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
        this.cx = from.cx + (cx - from.cx) * e; this.cy = from.cy + (cy - from.cy) * e;
        this.s = Math.exp(from.ls + (Math.log(s) - from.ls) * e);
        this.render();
        this.anim = t < 1 ? requestAnimationFrame(step) : 0;
      };
      this.anim = requestAnimationFrame(step);
    }
    stopAnim() { if (this.anim) cancelAnimationFrame(this.anim); this.anim = 0; }
    flyTo(latlng, zoom) {
      const [x, y] = project(latlng[0], latlng[1]);
      this.animateTo(x, y, zoom != null ? this.sFromZoom(zoom) : this.s);
      return this;
    }
    fitBounds(latlngs, o = {}) {
      if (!latlngs.length || !this.W) return this;
      const pts = latlngs.map((ll) => project(ll[0], ll[1]));
      const xs = pts.map((p) => p[0]); const ys = pts.map((p) => p[1]);
      const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
      const tl = o.paddingTopLeft || o.padding || [40, 40]; const br = o.paddingBottomRight || o.padding || [40, 40];
      const aw = Math.max(40, this.W - tl[0] - br[0]); const ah = Math.max(40, this.H - tl[1] - br[1]);
      let s = Math.min(aw / Math.max(x1 - x0, 1e-6), ah / Math.max(y1 - y0, 1e-6));
      s = Math.min(s, this.sFromZoom(o.maxZoom ?? 16));
      s = this.clampS(s);
      this.cx = (x0 + x1) / 2 + (br[0] - tl[0]) / 2 / s;
      this.cy = (y0 + y1) / 2 + (br[1] - tl[1]) / 2 / s;
      this.s = s; this.clampCenter(); this.schedule();
      return this;
    }
    zoomAround(clientX, clientY, factor, animate) {
      const [wx, wy] = this.screenToWorld(clientX, clientY);
      const r = this.el.getBoundingClientRect();
      const ns = this.clampS(this.s * factor);
      const ncx = wx - (clientX - r.left - this.W / 2) / ns; const ncy = wy - (clientY - r.top - this.H / 2) / ns;
      if (animate) this.animateTo(ncx, ncy, ns, 250);
      else { this.cx = ncx; this.cy = ncy; this.s = ns; this.clampCenter(); this.schedule(); }
    }

    // ── layers & markers
    layer(name) {
      if (!this.layers.has(name)) this.layers.set(name, { g: mk('g', { class: `vm-layer-${name}` }, this.gOverlay), markers: new Set() });
      return this.layers.get(name);
    }
    marker(layerName, latlng, o = {}) {
      const layer = this.layer(layerName);
      const m = new Marker(this, layer, latlng, o);
      layer.markers.add(m); this.markers.add(m);
      return m;
    }
    polyline(layerName, latlngs, o = {}) {
      const layer = this.layer(layerName);
      const line = new Line(this, layer, latlngs, o);
      layer.markers.add(line); // removed by clearLayer, but never rescaled like point markers
      return line;
    }
    clearLayer(name) { const l = this.layers.get(name); if (l) [...l.markers].forEach((m) => m.remove()); }
    setLayerVisible(name, on) { this.layer(name).g.style.display = on ? '' : 'none'; if (!on) this.closePopup(); }

    // ── popup & tooltip (HTML overlays positioned over the SVG)
    openPopup(m) {
      const html = typeof m.popup === 'function' ? m.popup() : m.popup;
      if (html == null) return;
      this.pop = { m };
      this.popEl.innerHTML = `<div class="vm-pop-box"><button type="button" class="vm-pop-x" aria-label="Close">×</button>${html}</div>`;
      this.popEl.hidden = false;
      this.hideTip();
      this.positionOverlays();
    }
    closePopup() { this.pop = null; this.popEl.hidden = true; this.popEl.innerHTML = ''; }
    showTip(m) {
      if (!m.tip || this.pop?.m === m) return;
      this.tipM = m;
      this.tipEl.innerHTML = `<div class="vm-tip-box">${esc(m.tip)}</div>`;
      this.tipEl.hidden = false;
      this.positionOverlays();
    }
    hideTip() { this.tipM = null; this.tipEl.hidden = true; }
    positionOverlays() {
      for (const [el, m] of [[this.popEl, this.pop?.m], [this.tipEl, this.tipM]]) {
        if (!m) continue;
        const [sx, sy] = this.worldToScreen(m.x, m.y);
        el.style.transform = `translate(${sx}px, ${sy - (m.o.shape === 'pin' ? 24 : (m.o.r || 8))}px)`;
      }
    }

    // ── events
    on(ev, fn) { (this.handlers[ev] ||= []).push(fn); return this; }
    emit(ev, arg) { (this.handlers[ev] || []).forEach((fn) => fn(arg)); }
    userMove() { this.userMoved = true; this.emit('movestart'); }

    bind() {
      const el = this.el;
      el.addEventListener('pointerdown', (e) => this.down(e));
      el.addEventListener('pointermove', (e) => this.move(e));
      el.addEventListener('pointerup', (e) => this.up(e));
      el.addEventListener('pointercancel', (e) => { this.pointers.delete(e.pointerId); this.pinch = null; this.drag = null; this.endGesture(); });
      el.addEventListener('wheel', (e) => {
        e.preventDefault();
        const dy = e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1);
        this.stopAnim(); this.userMove();
        this.zoomAround(e.clientX, e.clientY, Math.exp(-dy * (e.ctrlKey ? 0.01 : 0.002)), false);
      }, { passive: false });
      el.addEventListener('pointerover', (e) => {
        if (e.pointerType !== 'mouse' || this.drag) return;
        const m = this.byEl.get(e.target.closest?.('.vm-mk'));
        if (m) this.showTip(m);
      });
      el.addEventListener('pointerout', (e) => {
        const m = this.byEl.get(e.target.closest?.('.vm-mk'));
        if (m && !m.el.contains(e.relatedTarget)) m.closeTooltip();
      });
      el.addEventListener('click', (e) => {
        const z = e.target.closest('[data-vz]');
        if (z) { const r = el.getBoundingClientRect(); this.userMove(); this.zoomAround(r.left + this.W / 2, r.top + this.H / 2, z.dataset.vz === '1' ? 2 : 0.5, true); return; }
        if (e.target.closest('[data-vlocate]')) { this.locate(); return; }
        if (e.target.closest('.vm-pop-x')) this.closePopup();
      });
      el.addEventListener('keydown', (e) => {
        const step = 80 / this.s;
        const k = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
        if (k) { e.preventDefault(); this.userMove(); this.animateTo(this.cx + k[0], this.cy + k[1], this.s, 150); return; }
        if (e.key === '+' || e.key === '=') { this.userMove(); this.animateTo(this.cx, this.cy, this.s * 2, 200); }
        if (e.key === '-' || e.key === '_') { this.userMove(); this.animateTo(this.cx, this.cy, this.s / 2, 200); }
        if (e.key === 'Escape') this.closePopup();
      });
    }
    down(e) {
      if (e.target.closest('.vm-pop, .vm-ctrl, .vm-attr')) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      try { this.el.setPointerCapture(e.pointerId); } catch { /* pointer already gone; keep handling the gesture */ }
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      this.stopAnim();
      if (this.pointers.size === 1) {
        this.drag = { x: e.clientX, y: e.clientY, cx: this.cx, cy: this.cy, moved: false, target: e.target, samples: [[performance.now(), e.clientX, e.clientY]] };
      } else if (this.pointers.size === 2) {
        if (this.drag) this.drag.moved = true;
        const [a, b] = [...this.pointers.values()];
        this.pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, s: this.s, world: this.screenToWorld((a.x + b.x) / 2, (a.y + b.y) / 2) };
        this.startGesture();
      }
    }
    move(e) {
      if (!this.pointers.has(e.pointerId)) return;
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.pinch && this.pointers.size >= 2) {
        const [a, b] = [...this.pointers.values()];
        const r = this.el.getBoundingClientRect();
        this.s = this.clampS((this.pinch.s * Math.hypot(a.x - b.x, a.y - b.y)) / this.pinch.d);
        this.cx = this.pinch.world[0] - ((a.x + b.x) / 2 - r.left - this.W / 2) / this.s;
        this.cy = this.pinch.world[1] - ((a.y + b.y) / 2 - r.top - this.H / 2) / this.s;
        this.clampCenter(); this.schedule();
        return;
      }
      const g = this.drag;
      if (!g) return;
      const dx = e.clientX - g.x; const dy = e.clientY - g.y;
      if (!g.moved && Math.hypot(dx, dy) < 6) return;
      if (!g.moved) { g.moved = true; this.startGesture(); }
      this.cx = g.cx - dx / this.s; this.cy = g.cy - dy / this.s;
      this.clampCenter();
      g.samples.push([performance.now(), e.clientX, e.clientY]);
      if (g.samples.length > 6) g.samples.shift();
      this.schedule();
    }
    up(e) {
      if (!this.pointers.has(e.pointerId)) return;
      this.pointers.delete(e.pointerId);
      if (this.pinch) {
        if (this.pointers.size < 2) {
          this.pinch = null;
          const rest = [...this.pointers.values()][0];
          this.drag = rest ? { x: rest.x, y: rest.y, cx: this.cx, cy: this.cy, moved: true, samples: [] } : null;
          if (!rest) this.endGesture();
        }
        return;
      }
      const g = this.drag;
      this.drag = null;
      if (!g) return;
      if (!g.moved) { this.tap(e, g.target); return; }
      const sm = g.samples;
      if (!REDUCED && sm.length >= 2) {
        const [t0, x0, y0] = sm[0]; const [t1, x1, y1] = sm[sm.length - 1];
        if (t1 > t0 && performance.now() - t1 < 80) {
          const vx = (x1 - x0) / (t1 - t0); const vy = (y1 - y0) / (t1 - t0);
          if (Math.hypot(vx, vy) > 0.3) { this.coast(vx, vy); return; }
        }
      }
      this.endGesture();
    }
    startGesture() { this.gesture = true; this.svg.classList.add('moving'); this.hideTip(); this.userMove(); }
    endGesture() { this.gesture = false; this.svg.classList.remove('moving'); this.schedule(); }
    coast(vx, vy) {
      let last = performance.now();
      const step = (now) => {
        const dt = Math.min(48, now - last); last = now;
        this.cx -= (vx * dt) / this.s; this.cy -= (vy * dt) / this.s;
        this.clampCenter();
        const f = 0.995 ** dt; vx *= f; vy *= f;
        this.render();
        if (Math.hypot(vx, vy) > 0.02) this.anim = requestAnimationFrame(step);
        else { this.anim = 0; this.endGesture(); }
      };
      this.anim = requestAnimationFrame(step);
    }
    // Lines are hit-tested geometrically: WebKit mis-hit-tests strokes drawn with non-scaling-stroke.
    lineAt(clientX, clientY, px = 16) {
      const [wx, wy] = this.screenToWorld(clientX, clientY);
      const tol = px / this.s;
      let best = null; let bestD = tol;
      for (const layer of this.layers.values()) {
        if (layer.g.style.display === 'none') continue;
        for (const m of layer.markers) {
          if (!(m instanceof Line)) continue;
          const p = m.pts;
          for (let i = 1; i < p.length; i++) {
            const [ax, ay] = p[i - 1]; const [bx, by] = p[i];
            const dx = bx - ax; const dy = by - ay; const L = dx * dx + dy * dy;
            const t = L ? Math.max(0, Math.min(1, ((wx - ax) * dx + (wy - ay) * dy) / L)) : 0;
            const d = Math.hypot(wx - ax - t * dx, wy - ay - t * dy);
            if (d < bestD) { bestD = d; best = m; }
          }
        }
      }
      return best;
    }
    tap(e, target) {
      let m = this.byEl.get(target?.closest?.('.vm-mk'));
      if (!m || m instanceof Line) m = this.lineAt(e.clientX, e.clientY) || m; // point markers win over lines
      if (m) { m.fire('click'); if (m.popup) m.openPopup(); return; }
      const now = performance.now();
      const lt = this.lastTap;
      if (lt && now - lt.t < 320 && Math.hypot(e.clientX - lt.x, e.clientY - lt.y) < 30) {
        this.lastTap = null; this.userMove();
        this.zoomAround(e.clientX, e.clientY, 2, true);
        return;
      }
      this.lastTap = { t: now, x: e.clientX, y: e.clientY };
      this.closePopup();
      const [wx, wy] = this.screenToWorld(e.clientX, e.clientY);
      this.emit('click', { latlng: unproject(wx, wy) });
    }
    locate() {
      if (!navigator.geolocation) return;
      navigator.geolocation.getCurrentPosition((p) => {
        const ll = [p.coords.latitude, p.coords.longitude];
        this.clearLayer('me');
        this.marker('me', ll, { shape: 'me', title: 'You are here' });
        this.userMove(); this.flyTo(ll, 16);
        this.emit('locate', { latlng: ll });
      }, () => this.emit('locateerror'), { enableHighAccuracy: true, timeout: 10000 });
    }
  }

  VectorMap.load = (base = 'map/', version = '') => {
    if (store.ready) return store.ready;
    const get = (n) => fetch(`${base}${n}.json${version ? `?v=${version}` : ''}`).then((r) => { if (!r.ok) throw new Error(`${n}.json: HTTP ${r.status}`); return r.json(); });
    store.ready = get('core').then(ingest);
    store.streets = store.ready.then(() => get('streets')).then(ingest);
    store.streets.catch((e) => console.warn('Street detail failed to load', e));
    return store.ready;
  };
  VectorMap.findIntersection = findIntersection;
  VectorMap.streetBetween = streetBetween;
  VectorMap.project = project;
  VectorMap.unproject = unproject;
export { VectorMap };
