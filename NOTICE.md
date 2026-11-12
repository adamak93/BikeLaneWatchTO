# Notices: third-party data and content

The MIT License in [LICENSE](LICENSE) covers this project's own code and text. It does **not** cover the third-party data below, which stays under its owners' terms.

## City of Toronto Open Data

> Contains information licensed under the Open Government Licence – Toronto.

Licence: <https://open.toronto.ca/open-data-license/>

| Dataset | How it's used | Files |
|---|---|---|
| [Traffic Cameras](https://open.toronto.ca/dataset/traffic-cameras/) | The camera list (IDs, locations, names) is bundled. **The camera images are not in this repo.** Visitors' browsers load them live from the City's servers (`opendata.toronto.ca`). | `legacy/site/cameras.json` (via `legacy/tools/update-cameras.py`) |
| [Toronto Centreline (TCL)](https://open.toronto.ca/dataset/toronto-centreline-tcl/) | Streets, shoreline, rivers and rail, simplified into the basemap. Also used for offline intersection lookup. | `legacy/site/basemap/core.json`, `legacy/site/basemap/streets.json` (via `legacy/tools/build-basemap.py`) |
| [Cycling Network](https://open.toronto.ca/dataset/cycling-network/) | Bike lanes, cycle tracks and trails on the map, including the highlighted Bill 212 corridors | `legacy/site/basemap/core.json` |

Notes on the camera feed:
- **The City runs it.** The City controls the images, their update rate, and whether a camera is online. This project doesn't host, store or alter them, and can't guarantee they're current or available.
- **Images update every few minutes.** Each image has its capture time printed on it by the City. The site's "Updated" label shows when the page last re-requested the images, not when they were taken.
- **No endorsement.** Use of City data doesn't mean the City of Toronto endorses this project. Keep the "Map data © City of Toronto" credit and the attribution in the Info tab, including in forks.

`legacy/site/og.jpg` (the link-preview image) is drawn from the Centreline and Cycling Network data above.

## Other services the site loads at runtime (nothing redistributed)
- **Bluesky:** reports and livestream posts are public posts read through Bluesky's public API, shown with credit and links back to their authors. Authors keep the rights to their posts and media.
- **YouTube, Twitch, Kick:** streams play in those services' own embedded players, under their terms.
- **OpenStreetMap Nominatim:** used only when someone types a street address, rather than an intersection, into a report. Data © OpenStreetMap contributors, ODbL.

## Name
The license covers the code, not the name. If you fork this, please **use your own name, hashtag and trusted sources**, so a copy can't be mistaken for the original's verified reports. Visitors make safety decisions based on what this site marks as verified.
