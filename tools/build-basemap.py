#!/usr/bin/env python3
"""Build the self-hosted vector basemap (site/map/core.json + site/map/streets.json).

Source: City of Toronto Open Data, Open Government Licence – Toronto
  • Toronto Centreline (TCL) — every street, the shoreline, rivers, rail
  • Cycling Network         — bike lanes, cycle tracks and trails

Geometry is projected to a flat local grid (metres, y pointing down), simplified,
snapped to Q-metre integers, joined into continuous lines per street, and
delta-encoded. The browser draws it as SVG, so no map tiles are needed.

  python3 tools/build-basemap.py              # downloads ~97 MB into a temp cache
  python3 tools/build-basemap.py --cache DIR  # reuse previously downloaded files
"""
import argparse, collections, gzip, json, math, pathlib, tempfile, urllib.request

TCL_URL = ("https://ckan0.cf.opendata.inter.prod-toronto.ca/dataset/1d079757-377b-4564-82df-eb5638583bfb/"
           "resource/7bc94ccf-7bcf-4a7d-88b1-bdfc8ec5aaf1/download/centreline-version-2-4326.geojson")
CYC_URL = ("https://ckan0.cf.opendata.inter.prod-toronto.ca/dataset/abbe5ee3-e249-4f86-a219-f0022eaddcc9/"
           "resource/023da9a2-8848-4e10-9cad-e7f9119cd874/download/cycling-network-4326.geojson")
ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "public" / "map"
# The Bill 212 bike lanes: one definition, shared with the Worker (which permits count).
CORRIDORS = json.loads((ROOT / "src" / "shared" / "corridors.json").read_text(encoding="utf-8"))["corridors"]

LAT0, LNG0 = 43.7, -79.4
KX = 111320 * math.cos(math.radians(LAT0))   # metres per degree of longitude at LAT0
KY = 110540                                   # metres per degree of latitude
Q = 4                                         # grid size in metres (1 unit = 4 m)
TOL = 4                                       # simplification tolerance in metres

# Centreline feature type → map class.  Order here = draw order (bottom first).
ROAD = {
    "Local": "l", "Access Road": "l", "Other Ramp": "l",
    "Collector": "c", "Collector Ramp": "c",
    "Minor Arterial": "m",
    "Major Arterial": "a", "Major Arterial Ramp": "a",
    "Expressway": "x", "Expressway Ramp": "x",
    "Major Railway": "rail", "River": "r", "Creek/Tributary": "r",
}
STREETS_FILE = {"l"}  # loaded second, after the core map is on screen

def within(v, rng):
    return rng[0] <= v <= rng[1]

def corridor_at(name, lat, lng):
    """Same rule as corridorAt() in src/shared/corridors.ts."""
    for c in CORRIDORS:
        if name not in c["roads"]: continue
        if "lng" in c and not within(lng, c["lng"]): continue
        if "lat" in c and not any(within(lat, r) for r in c["lat"]): continue
        return c
    return None

def threatened(p, geom):
    """A bike lane or cycle track on one of the Bill 212 corridors (highlighted on the map)."""
    infra = (p.get("INFRA_HIGHORDER") or "") + (p.get("INFRA_LOWORDER") or "")
    if "Track" not in infra and "Bike Lane" not in infra:
        return None
    line = geom["coordinates"][0]
    lng, lat = line[len(line) // 2][:2]   # the segment's middle point
    return corridor_at(p.get("STREET_NAME") or "", lat, lng)

def bike_class(p, geom):
    infra = ((p.get("INFRA_HIGHORDER") or "") + " " + (p.get("INFRA_LOWORDER") or "")).lower()
    if threatened(p, geom): return "t"
    if "trail" in infra or "park road" in infra: return "bt"
    if any(k in infra for k in ("track", "bike lane", "contra-flow", "contraflow", "buffered")): return "b"
    return None  # sharrows / signed routes: too faint to be worth drawing

proj = lambda lng, lat: ((lng - LNG0) * KX, (LAT0 - lat) * KY)

def simplify(pts, tol):
    """Douglas–Peucker, iterative."""
    if len(pts) < 3: return pts
    keep = [False] * len(pts); keep[0] = keep[-1] = True
    stack = [(0, len(pts) - 1)]
    while stack:
        a, b = stack.pop()
        (x1, y1), (x2, y2) = pts[a], pts[b]
        dx, dy = x2 - x1, y2 - y1; L = math.hypot(dx, dy)
        idx, dmax = -1, tol
        for k in range(a + 1, b):
            # distance to the chord; for closed rings (chord of length 0) distance to the endpoint
            d = abs(dy * pts[k][0] - dx * pts[k][1] + x2 * y1 - y2 * x1) / L if L > 1e-6 else math.dist(pts[k], pts[a])
            if d > dmax: idx, dmax = k, d
        if idx >= 0:
            keep[idx] = True; stack += [(a, idx), (idx, b)]
    return [p for p, k in zip(pts, keep) if k]

def join(lines):
    """Chain polylines whose endpoints touch into longer polylines."""
    key = lambda p: (round(p[0] / Q), round(p[1] / Q))
    ends = collections.defaultdict(list)
    for i, l in enumerate(lines):
        ends[key(l[0])].append(i); ends[key(l[-1])].append(i)
    used, out = set(), []
    for i in range(len(lines)):
        if i in used: continue
        used.add(i); cur = list(lines[i])
        for _ in (0, 1):
            while True:
                k = key(cur[-1]); nxt = next((j for j in ends[k] if j not in used), None)
                if nxt is None: break
                used.add(nxt); seg = lines[nxt]
                cur += (seg if key(seg[0]) == k else seg[::-1])[1:]
            cur.reverse()
        out.append(cur)
    return out

def encode(pts):
    ints = [(round(x / Q), round(y / Q)) for x, y in simplify(pts, TOL)]
    dedup = [ints[0]] + [b for a, b in zip(ints, ints[1:]) if a != b]
    flat = [dedup[0][0], dedup[0][1]]
    for (ax, ay), (bx, by) in zip(dedup, dedup[1:]): flat += [bx - ax, by - ay]
    return flat

def fetch(url, path):
    if not path.exists():
        print(f"Downloading {url.rsplit('/', 1)[-1]} …")
        req = urllib.request.Request(url, headers={"User-Agent": "bike-lane-watch/1.0"})
        path.write_bytes(urllib.request.urlopen(req, timeout=300).read())
    return json.loads(path.read_text())["features"]

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--cache", default=str(pathlib.Path(tempfile.gettempdir()) / "bike-lane-watch-basemap"))
    cache = pathlib.Path(ap.parse_args().cache); cache.mkdir(parents=True, exist_ok=True)
    tcl = fetch(TCL_URL, cache / "tcl.geojson")
    cyc = fetch(CYC_URL, cache / "cyc.geojson")

    groups = collections.defaultdict(list)   # (class, name) → [polyline]
    shore = []
    for f in tcl:
        p = f["properties"]; kind = p.get("FEATURE_CODE_DESC")
        for line in f["geometry"]["coordinates"]:
            pts = [proj(*c[:2]) for c in line]
            if kind == "Major Shoreline": shore.append(pts)
            elif kind in ROAD:
                cls = ROAD[kind]
                name = (p.get("LINEAR_NAME_FULL") or "") if cls in "lcmax" else ""
                groups[(cls, name)].append(pts)
    found = collections.defaultdict(lambda: [math.inf, -math.inf, math.inf, -math.inf, 0])
    for f in cyc:
        cls = bike_class(f["properties"], f["geometry"])
        if cls == "t":   # print each corridor's extent, to check against corridors.json
            c = found[threatened(f["properties"], f["geometry"])["id"]]
            for lng, lat, *_ in (pt for line in f["geometry"]["coordinates"] for pt in line):
                c[:4] = [min(c[0], lat), max(c[1], lat), min(c[2], lng), max(c[3], lng)]
            c[4] += 1
        if cls:
            for line in f["geometry"]["coordinates"]:
                groups[(cls, "")].append([proj(*c[:2]) for c in line])
    for c in CORRIDORS:
        e = found.get(c["id"])
        print(f"corridor {c['id']:10s} " + (f"{e[4]:3d} segments, lat {e[0]:.4f}..{e[1]:.4f}, lng {e[2]:.4f}..{e[3]:.4f}" if e else "NO SEGMENTS FOUND"))

    # Lake: the longest open shoreline chain, closed off along the bottom of the map. Closed rings are islands.
    chains = join(shore)
    closed = [c for c in chains if math.dist(c[0], c[-1]) < Q * 2 and len(c) > 3]
    open_ = [c for c in chains if c not in closed and len(c) > 2]
    # The mainland shore arrives in pieces whose ends nearly touch: stitch them west → east.
    start = min(open_, key=lambda c: min(c[0][0], c[-1][0]))
    main = start if start[0][0] < start[-1][0] else start[::-1]
    rest = [c for c in open_ if c is not start]
    while rest:
        best = min(rest, key=lambda c: min(math.dist(main[-1], c[0]), math.dist(main[-1], c[-1])))
        gap = min(math.dist(main[-1], best[0]), math.dist(main[-1], best[-1]))
        if gap > 500: break
        main += best if math.dist(main[-1], best[0]) <= math.dist(main[-1], best[-1]) else best[::-1]
        rest.remove(best)
    open_ = [main] + rest
    all_y = [y for c in chains for _, y in c]
    bottom = max(all_y) + 4000
    lake = main + [(main[-1][0] + 3000, main[-1][1]), (main[-1][0] + 3000, bottom), (main[0][0] - 3000, bottom), (main[0][0] - 3000, main[0][1])]

    files = {"core": {"names": [], "lines": collections.defaultdict(list)}, "streets": {"names": [], "lines": collections.defaultdict(list)}}
    name_idx = {"core": {}, "streets": {}}
    bbox = [math.inf, math.inf, -math.inf, -math.inf]
    for (cls, name), lines in groups.items():
        which = "streets" if cls in STREETS_FILE else "core"
        if name and name not in name_idx[which]:
            name_idx[which][name] = len(files[which]["names"]); files[which]["names"].append(name)
        ni = name_idx[which].get(name, -1)
        for l in join(lines):
            enc = encode(l)
            if len(enc) < 4 and cls != "l": continue
            files[which]["lines"][cls].append([ni] + enc)
            for x, y in l:
                bbox = [min(bbox[0], x / Q), min(bbox[1], y / Q), max(bbox[2], x / Q), max(bbox[3], y / Q)]
    rings = [r for r in (encode(c) for c in closed) if len(r) >= 8]   # drop islands that simplify to nothing
    files["core"]["water"] = {"lake": [encode(lake)], "islands": rings, "shore": [encode(c) for c in open_[1:]]}

    OUT.mkdir(parents=True, exist_ok=True)
    meta = {"v": 1, "q": Q, "lat0": LAT0, "lng0": LNG0, "kx": KX, "ky": KY, "bbox": [round(b) for b in bbox],
            "attribution": "Contains information licensed under the Open Government Licence – Toronto"}
    for which, data in files.items():
        body = {**meta, "names": data["names"], "lines": data["lines"]}
        if "water" in data: body["water"] = data["water"]
        raw = json.dumps(body, separators=(",", ":"), ensure_ascii=False).encode()
        (OUT / f"{which}.json").write_bytes(raw)
        n = sum(len(v) for v in data["lines"].values())
        print(f"{which}.json  {n:6d} lines  {len(raw)/1024:6.0f} KB raw  {len(gzip.compress(raw, 9))/1024:5.0f} KB gzip  "
              + " ".join(f"{k}:{len(v)}" for k, v in sorted(data["lines"].items())))
    print(f"lake ring points: {len(lake)}, islands: {len(rings)}, loose shoreline pieces: {len(open_) - 1}")

if __name__ == "__main__":
    main()
