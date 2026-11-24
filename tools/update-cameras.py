#!/usr/bin/env python3
"""Refresh public/cameras.json from City of Toronto Open Data (Traffic Cameras).

The City's portal doesn't allow cross-origin requests, so the site ships a
compact snapshot of the camera list. Images themselves load live from the City.
Run occasionally:  python3 tools/update-cameras.py
"""
import json, pathlib, urllib.request, datetime

SRC = ("https://ckan0.cf.opendata.inter.prod-toronto.ca/dataset/a3309088-5fd4-4d34-8297-77c8301840ac/"
       "resource/4a568300-c7f8-496d-b150-dff6f5dc6d4f/download/traffic-camera-list-4326.geojson")
OUT = pathlib.Path(__file__).resolve().parent.parent / "public" / "cameras.json"

req = urllib.request.Request(SRC, headers={"User-Agent": "bike-lane-watch/1.0"})
features = json.load(urllib.request.urlopen(req, timeout=60))["features"]

def title(s):
    return " ".join(w.capitalize() if len(w) > 2 or w in ("st", "rd", "dr") else w.upper() for w in s.lower().split())

cams = []
for f in features:
    p = f["properties"]
    lng, lat = f["geometry"]["coordinates"][0]
    name = title(p["MAINROAD"]) + (" & " + title(p["CROSSROAD"]) if p.get("CROSSROAD") else "")
    cams.append([p["REC_ID"], round(lat, 5), round(lng, 5), name])

cams.sort()
OUT.write_text(json.dumps({
    "source": "City of Toronto Open Data — Traffic Cameras (Open Government Licence – Toronto)",
    "updated": datetime.date.today().isoformat(),
    "cameras": cams,
}, separators=(",", ":"), ensure_ascii=False))
print(f"Wrote {len(cams)} cameras to {OUT}")
