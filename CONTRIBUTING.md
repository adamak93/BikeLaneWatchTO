# Running, forking and contributing

Bike Lane Watch TO is plain HTML, CSS and JavaScript. There's **no build step, no framework, no dependencies to install, no accounts and no API keys.** If you can run Node, you can run it.

## Quick start

You need **Node 20+**. Python 3 is optional, and only needed for refreshing City data.

```bash
git clone <your fork's URL>
cd BikeLaneWatchTO
npm run dev
```

Then open:
- **http://localhost:8000/?demo**: sample reports and the active works stripe. A striped "SAMPLE DATA" bar marks it.
- **http://localhost:8000/**: live data from Bluesky. With no `TRUSTED_SOURCES` set, everything shows as unverified, so tap **Unverified** to see it.

`npm run dev` serves `site/` with caching turned off, so a page reload always picks up your edits. You can also use `python3 -m http.server 8000 --directory site`.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Serves `site/` on port 8000 (`--port 3000` or `PORT=3000` to change it) |
| `npm run dev:phone` | Same, but reachable from a phone on your Wi-Fi (prints the address) |
| `npm run dev:worker` | Runs the site and the Cloudflare Worker locally on port 8787 (downloads Wrangler on first run). See "The Worker" in the README |
| `npm run check` | All automated checks (also runs on GitHub for every push and pull request) |
| `npm run preview` | Builds `dist/` exactly as it would be deployed and serves it |
| `npm run release` | Checks, then builds `dist/` for deployment (needs `TRUSTED_SOURCES`) |
| `npm run images` | Re-renders `og.jpg` and the app icons (needs Chrome or Chromium) |
| `npm run data:cameras` | Refreshes `cameras.json` from Toronto Open Data |
| `npm run data:basemap` | Rebuilds `map/*.json` from Toronto Open Data (downloads about 97 MB to a temp folder) |

`npm` only runs these scripts. Nothing is installed, and there's no `node_modules` (`dev:worker` fetches Wrangler into npm's cache).

## How it fits together

```
site/                 everything that gets deployed
  index.html          page structure and all text: rights, legal help, timeline, privacy
  config.js           ← settings: hashtag, trusted sources, active works, map centre
  core.js             pure logic: Bluesky post → report/stream, Toronto time, link safety (tested)
  bsky.js             Bluesky reader + verification, shared with the Worker (tested)
  app.js              UI: tabs, /api/status polling, sheets, cameras, sharing
  cameras.js          camera list, image addresses, closest cameras to a crew or removal
  basemap.js          the self-hosted SVG map: gestures, labels, markers, offline geocoding
  map/*.json          basemap data (generated, committed)
  styles.css          mobile-first styles; the desktop layout is the min-width: 900px block
worker/               Cloudflare Worker: timers that refresh Bluesky + City permits, /api/status
wrangler.jsonc        Worker settings (name, site folder, timers, KV)
tools/                dev server, checks, release, image and data builders
```

**Data flow:** every few minutes the Worker searches Bluesky for posts with the hashtag, reads each trusted source's feed, and reads the City's road-restriction permits. It saves the result in Cloudflare KV, and the page reads it from `/api/status`. If that's unavailable (for example with `npm run dev`), the browser reads Bluesky itself. A repost by a trusted source marks a post verified (see the README). The map, cameras and bike network come from City of Toronto Open Data, bundled with the site. There's no database and no accounts.

## Testing

**Automated:** `npm run check` runs the real `core.js` and `basemap.js` under Node. It covers:
- turning Bluesky-shaped posts into reports and streams, including the composer's shortened links
- Toronto time across daylight saving
- stream detection per platform
- link sanitising
- offline intersection lookup against known coordinates
- placing every `ACTIVE_WORKS` entry
- the shared Bluesky reader (a trusted-source repost comes back verified)
- City permits: picking out removal work, ignoring marathons and utility work, scheduled → underway → ended, and that the scan stays fast on a 4 MB feed
- file-size budgets
- that the security policy allows every outside service the code uses

Add a case there when you fix a parsing or geocoding bug.

**In a browser:**
- `?demo` covers every state (verified, upcoming, unverified, cleared; removal underway, scheduled and permit ended) without touching Bluesky or the Worker.
- Resize across 900px to check both the phone and desktop layouts. Browser dev tools' device mode is fine for layout, but not for touch.

**On a phone:**
- **Same Wi-Fi:** run `npm run dev:phone` and open the printed address. Location, share and copy need HTTPS on phones, so they won't work over this plain-HTTP address. Everything else does.
- **Real HTTPS:** a tunnel such as `cloudflared tunnel --url http://localhost:8000` gives you a temporary `https://` URL where those work too.
- **iOS Simulator** (Xcode): Safari in the simulator reaches `http://localhost:8000` directly. This is how pinch, pan and tap targets were tested.
- **Android Emulator** (Android Studio): use `http://10.0.2.2:8000`.

**The real Bluesky flow, without going public:** in your local `config.js`, set `HASHTAG` to something unique (for example `BLWtest` plus your initials) and `TRUSTED_SOURCES` to your own handle. Post from the site's **Report a crew** form, then repost as yourself to see it turn verified. Posts on Bluesky are public, so delete your test posts afterwards, and don't commit the test settings.

## Forking for your own group or city

**Use your own name, hashtag and trusted sources.** People make safety decisions based on what the site marks as verified, so a fork must never be mistaken for the original. The MIT license covers the code, not the name.

1. **Settings:** in `site/config.js`, set `SITE_NAME`, `HASHTAG` (pick one nobody else uses), `TRUSTED_SOURCES`, `SITE_URL`, and optionally `TIPS_EMAIL`.
2. **Text:** in `site/index.html`, update the rights, legal help and removal timeline. Phone numbers and laws are Ontario-specific.
3. **Images:** run `npm run images` so the preview card shows your name.
4. **Deploy:** run `npm run release` and upload `dist/` to Netlify or Cloudflare Pages. For GitHub Pages, opt in to `.github/workflows/deploy-pages.yml`; see the comments at its top.

**Another city:** the map, geocoder and cameras use Toronto's Open Data. You'd need to point `tools/build-basemap.py` at your city's street centreline and cycling network (or OpenStreetMap), change the projection centre in it and in `basemap.js`, and replace the camera source. The rest of the site is city-agnostic.

## Code conventions

- **No build step, no dependencies.** Modern browser JavaScript only. Don't add a bundler or framework.
- **Escape everything from outside.** Post text, names and URLs go through `esc()`, and links through `safeUrl()`, before reaching HTML.
- **No inline scripts or `on…=` attributes.** The Content-Security-Policy blocks them, and `npm run check` fails on them. If you add a new outside service, add it to the policy in `index.html`, and the check will tell you if you forget.
- **Phones first.** Write base styles for phones, then adjust in the `min-width: 900px` block.
- **Keep it light.** The check enforces size budgets for the map data.
- **Never** store visitor data, add analytics or require an account.

## Pull request checklist
- [ ] `npm run check` passes
- [ ] Tried it at phone width and desktop width (and with `?demo`)
- [ ] New outside services are added to the CSP in `index.html`
- [ ] No test hashtag, test trusted sources or personal info in `config.js`

## License, data and attribution
Code and text are [MIT](LICENSE). By contributing, you agree your contribution is released under the same license.

The street map, bike network and traffic cameras are from the City of Toronto, under the [Open Government Licence – Toronto](https://open.toronto.ca/open-data-license/). Keep the "Map data © City of Toronto" credit and the attribution in the Info tab. Camera images aren't in the repo; browsers load them live from the City. See [NOTICE.md](NOTICE.md). Reports and streams are public Bluesky posts, displayed with links back to their authors.
