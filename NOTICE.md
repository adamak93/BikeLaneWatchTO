# Notices: third-party data and content

The MIT License in [LICENSE](LICENSE) covers this project's own code and text. It does **not** cover the third-party data below, which stays under its owners' terms.

## City of Toronto Open Data

> Contains information licensed under the Open Government Licence – Toronto.

Licence: <https://open.toronto.ca/open-data-license/>

| Dataset | How it's used | Files |
|---|---|---|
| [Toronto Centreline (TCL)](https://open.toronto.ca/dataset/toronto-centreline-tcl/) | Streets, shoreline, rivers and rail, simplified into the basemap. Also used for offline intersection lookup. | `public/basemap/core.json`, `public/basemap/streets.json` (via `tools/build-basemap.py`) |
| [Cycling Network](https://open.toronto.ca/dataset/cycling-network/) | Bike lanes, cycle tracks and trails on the map, including the highlighted Bill 212 corridors | `public/basemap/core.json` |

Road restrictions (removal work and City work on the map) are read from the City's [Road Restrictions](https://open.toronto.ca/dataset/road-restrictions/) feed by the Worker, and shown in the City's own words.

- **No endorsement.** Use of City data doesn't mean the City of Toronto endorses this project. Keep the "Map data © City of Toronto" credit and the attribution in the Info tab, including in forks.

`public/og.jpg` (the link-preview image) is drawn from the Centreline and Cycling Network data above.

## Other services the site loads at runtime (nothing redistributed)
- **Bluesky:** reports are public posts read through Bluesky's public API, shown with credit and links back to their authors. Authors keep the rights to their posts and media.
- **OpenStreetMap Nominatim:** used only when someone types a street address, rather than an intersection, into a report. Data © OpenStreetMap contributors, ODbL.

## Name
The license covers the code, not the name. If you fork this, please **use your own name, hashtag and trusted sources**, so a copy can't be mistaken for the original's verified reports. Visitors make safety decisions based on what this site marks as verified.
