/* City of Toronto traffic cameras: the camera list, image addresses and "which cameras are near
 * this?" lookups. No DOM: shared by the site (app.js) and the automated checks (tools/check.mjs).
 *
 * The cameras publish still photos, not video. Each live photo refreshes every few minutes and is
 * about 150 KB, so the site only loads one when someone asks to see it. Each camera also has up to
 * four small fixed reference photos (one per direction) that show which way it's pointing, since
 * the operators turn them.
 */
(() => {
  'use strict';

  const BASE = 'https://opendata.toronto.ca/transportation/tmc/rescucameraimages';
  const DIRS = { N: 'North', E: 'East', S: 'South', W: 'West' };

  // cameras.json rows: [id, lat, lng, name, directions], directions like "NESW" (see tools/update-cameras.py)
  function parse(json) {
    const cams = json.cameras.map(([id, lat, lng, name, dirs = '']) => ({ id, lat, lng, name, dirs }));
    // Busy intersections often have two cameras a few metres apart under one name: add which corner.
    const byName = new Map();
    for (const c of cams) byName.set(c.name, [...(byName.get(c.name) || []), c]);
    for (const group of byName.values()) {
      if (group.length < 2) continue;
      const lat = group.reduce((t, c) => t + c.lat, 0) / group.length;
      const lng = group.reduce((t, c) => t + c.lng, 0) / group.length;
      for (const c of group) c.name += ` (${c.lat >= lat ? 'N' : 'S'}${c.lng >= lng ? 'E' : 'W'} corner)`;
    }
    return cams;
  }

  // The minute stamp makes the browser fetch a fresh photo at most once a minute.
  const liveUrl = (id, now = Date.now()) => `${BASE}/CameraImages/loc${id}.jpg?t=${Math.floor(now / 60000)}`;
  const directionPhotos = (cam) => [...cam.dirs].filter((d) => DIRS[d])
    .map((d) => ({ dir: DIRS[d], url: `${BASE}/ComparisonImages/loc${cam.id}${d.toLowerCase()}.jpg` }));

  // ───────── Distances (flat approximation, fine at city scale) ─────────
  const KM_PER_DEG_LAT = 110.54;
  const kmPerDegLng = (lat) => 111.32 * Math.cos((lat * Math.PI) / 180);
  function kmBetween(a, b) {
    return Math.hypot((b[0] - a[0]) * KM_PER_DEG_LAT, (b[1] - a[1]) * kmPerDegLng(a[0]));
  }
  function kmToLine(p, line) {
    if (line.length === 1) return kmBetween(p, line[0]);
    const kx = kmPerDegLng(p[0]);
    let best = Infinity;
    for (let i = 1; i < line.length; i++) {
      const ax = (line[i - 1][1] - p[1]) * kx; const ay = (line[i - 1][0] - p[0]) * KM_PER_DEG_LAT;
      const bx = (line[i][1] - p[1]) * kx; const by = (line[i][0] - p[0]) * KM_PER_DEG_LAT;
      const dx = bx - ax; const dy = by - ay; const len2 = dx * dx + dy * dy;
      const t = len2 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len2)) : 0;
      best = Math.min(best, Math.hypot(ax + t * dx, ay + t * dy));
    }
    return best;
  }

  // Closest cameras to a crew report ({ coords }) or a removal stretch ({ latlngs }), nearest first.
  function nearest(cams, target, { maxKm = 1.5, limit = 3 } = {}) {
    const dist = target.latlngs?.length ? (c) => kmToLine([c.lat, c.lng], target.latlngs)
      : target.coords ? (c) => kmBetween(target.coords, [c.lat, c.lng]) : null;
    if (!dist) return [];
    return cams.map((c) => ({ ...c, km: dist(c) }))
      .filter((c) => c.km <= maxKm)
      .sort((a, b) => a.km - b.km)
      .slice(0, limit);
  }
  const fmtDistance = (km) => (km < 1 ? `${Math.max(10, Math.round((km * 1000) / 10) * 10)} m` : `${km.toFixed(1)} km`);

  globalThis.BLWCameras = { parse, liveUrl, directionPhotos, kmBetween, kmToLine, nearest, fmtDistance };
})();
