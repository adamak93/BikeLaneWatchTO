# Bike Lane Watch TO

> **Status (Oct 14, 2026): working prototype, not launched yet.** The site runs end to end on live data and passes its automated checks. A few things need people, not code, before it goes public. See **[What's left](#whats-left)** below.

### Where things stand

**Built and tested**
- **The site:** a three-tab, phone-first static site (Map, Live, Rights & info) with a separate desktop layout. No accounts, no backend, no tracking.
- **Self-hosted vector map** of every Toronto street (about 255 KB, cached after the first visit):
  - the full cycling network, with the Bill 212 lanes highlighted
  - offline intersection lookup
  - a hazard stripe for confirmed removal work (currently Bloor St W, Clissold Rd to Royal York Rd)
- **Reports and livestreams** read live from Bluesky (`#TOBikeLaneWatch`), verified when a trusted source reposts them. The read path was tested against real posts; posting still needs a real end-to-end test (see below).
- **City of Toronto traffic cameras:** all 336, sorted by distance from active crews and works.
- **Rights & info:** Ontario know-your-rights guidance, legal contacts, a removal timeline and a privacy statement.
- **Production setup:** security policy, caching headers, link-preview image, app icons, and a release script that refuses to build without trusted sources.
- **Tested** in Chrome (phone and desktop sizes) and in iOS Safari on an iPhone simulator: pinch, pan, taps, deep links, all three tabs.

### What's left

**Blockers before launch** (need people):
- [ ] **Trusted sources:** `TRUSTED_SOURCES` in `site/config.js` is set to @cycletoronto and @thebikinglawyer. Get both accounts' OK before launch (they're named on the site), and explain the repost, `#cleared` and `#notverified` rules to them.
- [ ] **A real end-to-end test on Bluesky** using a throwaway hashtag: post a report and a livestream from the site, then repost, `#cleared` and `#notverified` it as a trusted source, and check each result on a phone.
- [ ] **Legal review:** a legal clinic reads the know-your-rights text. Confirm the duty counsel number's hours, which I couldn't verify, and which Bill 212 segments the map highlights.
- [ ] **Domain and deploy:** set `SITE_URL` (and `TIPS_EMAIL` if wanted), then run `npm run release` and upload `dist/`.

**Known issues:**
- [ ] **Traffic camera links reported as not working reliably.** I couldn't reproduce it. Opening a shared `#cam/…` link, tapping a camera tile, "Show on map", and tapping a camera on the map then "Open larger" all worked in Chrome and iOS Safari. The City's images load with or without a referrer. **To fix it we need a repro:** which link, which device and browser, and what happens instead. Please open an issue.
- [ ] **Not tested on a physical Android phone,** or on a mid-range phone over mobile data.
- [ ] **Camera "Updated" time** shows when the page last refreshed, not when the City captured the image. The capture time is printed on each image, but the label could be clearer.

**Risks to accept or watch:**
- **Bluesky search:** Bluesky could close logged-out search. Unverified reports would disappear, but verified ones keep working.
- **Active works are entered by hand** in `config.js` from news or Ministry notices. Someone needs to own updating them as work moves.
- **The removal timeline** in `index.html` needs updating as the court case moves (Cycle Toronto is seeking leave to appeal to the Supreme Court of Canada).

**Want to help?** Run it locally in one command (below), try to break it, and open an issue. [CONTRIBUTING.md](CONTRIBUTING.md) covers setup, testing on phones and forking.

---

A lightweight, mobile-first static site with three tabs:

| Tab | What's on it |
|---|---|
| **Map** | Verified crew locations from Bluesky. Toggles for unverified reports and City traffic cameras. A ＋ Report crew button |
| **Live** | Community livestreams (YouTube, Twitch and Kick play in the page; Instagram, TikTok and others link out) plus City of Toronto traffic cameras, sorted by distance from active crews |
| **Rights & info** | Duty counsel number, know-your-rights, legal help, a timeline of the removals, and how verification works |

**Phones** get a bottom tab bar, a pull-up crew list and full-screen sheets. **Desktop (900px and wider)** gets its own layout:
- tabs move into the header
- the map gets a docked sidebar, where hovering a report highlights its marker and clicking it flies the map there
- Live shows streams beside a camera wall, and each column scrolls on its own
- Rights & info keeps the emergency number and legal contacts in a sticky left column
- the report form is two columns

There are **no accounts, no RSVPs, no backend and no database.** Everything is plain files you can host anywhere for free.

**Run it locally** (Node 20+, nothing to install):
```
npm run dev        # then open http://localhost:8000/?demo
npm run check      # automated checks
```
Forking it, testing on a phone, or contributing? See [CONTRIBUTING.md](CONTRIBUTING.md).

**The map is self-hosted.** There are no map tiles and no third-party map servers. Every street in Toronto, the lake, rivers, rail and the full cycling network ship as two small files (about 250 KB gzipped). They're downloaded once and cached, and zooming and panning after that cost no data. The old tile map spent about 700 KB on its first screen alone. No outside server sees which streets visitors are looking at.

```
site/
  index.html            all content (rights, legal, removal timeline)
  styles.css            mobile-first styles, light + dark
  app.js                Bluesky reader, verification, map, streams, cameras, tab routing
  core.js               pure logic (post parsing, stream detection, Toronto time), shared with the checks
  basemap.js            the SVG map: pan/pinch/zoom, street labels, markers, popups, offline intersection lookup
  map/core.json         main roads, collectors, water, rail, cycling network (~89 KB gzipped, drawn first)
  map/streets.json      local streets (~166 KB gzipped, loads right after)
  config.js             ← the file you edit
  cameras.json          snapshot of the City's traffic camera list (images load live)
  icon.svg, *.png, manifest.webmanifest   app icons and home-screen install
  og.jpg                link-preview image (drawn from the real map)
  _headers              security and caching headers for Netlify / Cloudflare Pages
tools/serve.mjs          local dev server (`npm run dev`), no dependencies
tools/check.mjs          pre-deploy checks: runs the site's own code under Node, no dependencies
tools/release.mjs        checks, then builds dist/ with content-hashed asset URLs
tools/make-images.mjs    re-renders og.jpg and the PNG icons (needs Chrome)
tools/update-cameras.py  refreshes cameras.json from Toronto Open Data
tools/build-basemap.py   rebuilds map/*.json from Toronto Open Data (Centreline + Cycling Network)
```

## How submissions work
Submissions go through Bluesky, so the site never stores anything:

- **Report a crew:** ＋ Report crew → fill in the form → **Post on Bluesky**. The form opens the Bluesky composer with the text filled in, and the person adds photos or video there.
- **Add a live feed:** Live tab → 🔴 Add a live feed → paste the stream link → **Post on Bluesky**.
- **No Bluesky account?** Set `TIPS_EMAIL` and an "Email tip" button appears. Trusted sources re-post those tips themselves.

## Verification (trusted sources)
Only the handles listed in `TRUSTED_SOURCES` in `config.js` can verify. On Bluesky:

| Trusted source does | Result |
|---|---|
| Reposts the post | **Verified** |
| Quote-posts it with a note | **Verified**, and the note is shown |
| Quote-posts it with `#cleared` | **Cleared** (crew gone or stream over) |
| Quote-posts it with `#notverified` | Hidden from the unverified list |
| Posts their own report with the hashtag | **Verified**. Quote or link the original (news, video) as evidence |

Unverified items are hidden unless a visitor taps **Unverified**. Crew sightings expire 36 hours after their time, and live posts after 8 hours (both set in `config.js`).

## Sharing
- **Share** in the header uses the phone's native share sheet, or copies the link on desktop.
- Every crew, stream and camera has its own link: `#map/<id>`, `#live/<id>`, `#cam/8052`.
- Tabs are links too: `#map`, `#live`, `#info`.
- Add `?demo` to any URL to see sample data.

## Launch checklist
1. **Trusted sources:** confirm the accounts in `TRUSTED_SOURCES` have agreed, and know how reposts and the `#cleared` / `#notverified` tags work.
2. **End-to-end test** on a throwaway hashtag (change `HASHTAG`): post a report and a live link from the site, have a trusted source repost, quote-post with `#cleared` and with `#notverified`, and check each result on a phone. Then switch the hashtag back.
3. **Review:** a legal clinic reads the know-your-rights text; confirm phone numbers and the Bill 212 lanes highlighted on the map.
4. **Domain:** set `SITE_URL` in `config.js` (and `TIPS_EMAIL` if you want email tips), then run `node tools/make-images.mjs` if you changed the name or the works.
5. **Release:** `node tools/release.mjs` and upload `dist/`.

## Release and host (all free)
```
node tools/release.mjs        # runs every check, then builds dist/
```
The release stops if anything fails, including having no trusted sources (use `--allow-no-trusted-sources` for a soft launch). It stamps every file URL with a content hash, so visitors never get stale code after an update. No manual version bumps needed.

- **Netlify Drop or Cloudflare Pages:** drag the `dist/` folder onto the page. Both apply `_headers` automatically.
- **GitHub Pages:** publish `dist/`. The security policy lives in `index.html`, so it still applies; the caching headers don't.
- **Preview locally:** `npm run dev` (or `python3 -m http.server --directory site`), and add `?demo` to see sample data. `npm run preview` serves the exact release build. Demo mode shows a striped "SAMPLE DATA" banner so it can't pass for real reports.

`node tools/check.mjs` on its own runs the checks: post parsing (including Bluesky's shortened links), Toronto time across daylight saving, stream detection, link sanitising, offline intersections, that every active-works entry can be placed, file-size budgets, no inline scripts, and that the security policy allows every outside service the code calls.

## Active works (confirmed removals)
Edit `ACTIVE_WORKS` in `config.js`. No map rebuild is needed:
```js
{ street: 'Bloor St W', from: 'Clissold Rd', to: 'Royal York Rd', title: '…', start: '2026-10-13', end: '', details: '…', source: 'https://…' }
```
The site finds the street between the two cross streets and draws a yellow-and-black hazard stripe. It also adds a card at the top of the list, includes the stretch in "Near crews" cameras, and gives it a shareable link (`#map/works-1`). Entries disappear after `end` (YYYY-MM-DD). Use the City's street names, such as `Rd`, `Ave` and `St W`. `node tools/check.mjs` fails if a cross street can't be found, and prints the stretch's length so you can sanity-check it.

## The map
- **Yellow-and-black stripe:** removal confirmed underway (`ACTIVE_WORKS`).
- **Bright green with a glow:** the bike lanes named in Bill 212: the whole Bloor West bikeway from Yonge to Etobicoke, the Yonge cycle track up to Davisville, and University Ave. Thin green: the rest of the cycling network. Dashed green: trails.
- The `threatened()` function in `tools/build-basemap.py` sets which segments are highlighted. Edit it if the scope changes, then rebuild.
- Street labels appear as you zoom in: highways and arterials first, then collectors, then local streets.
- **Intersections are found offline.** "Bloor & Spadina" or "University and College" is matched against the street data in the browser. Only plain street addresses fall back to OpenStreetMap's Nominatim.
- The ◎ button shows your own location. It stays on your device.

## Keep it current
- `python3 tools/build-basemap.py` rebuilds the basemap (it downloads about 97 MB of City data into a temp folder). The release script versions it automatically.
- `python3 tools/update-cameras.py` refreshes the camera list. The City updates it rarely, and camera images are always live.
- The "About the removals" timeline in `index.html` is dated Oct 14, 2026. Update it as the case moves.
- Have a legal clinic look over the know-your-rights text, and re-check phone numbers now and then.

## Notes
- Twitch embeds only work on the domain the site is served from, which happens automatically. A YouTube channel's `/@name/live` link can't be embedded, so it links out. Paste the `youtube.com/live/<id>` link instead.
- The City's camera images are about 110 KB each, so the Live tab loads 12 at a time, lazy-loads them, and only refreshes while the tab is open.
- Nominatim is only used when someone types a street address rather than an intersection, which keeps its traffic low.
- Moderation guideline: don't verify posts that identify individual workers or show their faces.
- Tested in Chrome (phone and desktop sizes) and in iOS Safari on an iPhone simulator: pinch, pan, tap targets, deep links, camera tiles. Not yet tested on a physical Android phone.

## License
Code and text: [MIT](LICENSE). City of Toronto data (map, bike network, traffic cameras) stays under the Open Government Licence – Toronto. See [NOTICE.md](NOTICE.md), which also asks forks to use their own name and trusted sources.
