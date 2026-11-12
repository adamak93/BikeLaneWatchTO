# Bike Lane Watch TO

> **Status (Oct 14, 2026): working prototype, not launched yet.** The site runs end to end on live data and passes its automated checks. A few things need people, not code, before it goes public. See **[What's left](#whats-left)** below.

### Where things stand

**Built and tested**
- **The site:** a three-tab, phone-first static site (Get involved, Map, Rights & info) with a separate desktop layout. No accounts, no backend, no tracking.
- **Self-hosted vector map** of every Toronto street (about 255 KB, cached after the first visit):
  - the full cycling network, with the Bill 212 lanes highlighted
  - offline intersection lookup
  - a hazard stripe for confirmed removal work (currently Bloor St W, Clissold Rd to Royal York Rd)
- **Updates itself:** a Cloudflare Worker checks Bluesky every 3 minutes and the City's road-restriction permits every 15, and the site reads the result from `/api/status`. Removal permits on the Bill 212 streets appear on the map without anyone editing code. See [The Worker](#the-worker-self-updating-data).
- **Reports** read live from Bluesky (`#TOBikeLaneWatch`), verified when a trusted source reposts them. The read path was tested against real posts; posting still needs a real end-to-end test (see below).
- **City of Toronto traffic cameras:** all 336, sorted by distance from active crews and works.
- **Rights & info:** Ontario know-your-rights guidance, legal contacts, a removal timeline and a privacy statement.
- **Production setup:** security policy, caching headers, link-preview image, app icons, and a release script that refuses to build without trusted sources.
- **Tested** in Chrome (phone and desktop sizes) and in iOS Safari on an iPhone simulator: pinch, pan, taps, deep links, all three tabs.

### What's left

**Blockers before launch** (need people):
- [ ] **Trusted sources:** `TRUSTED_SOURCES` in `legacy/site/config.js` is set to @cycletoronto and @thebikinglawyer. Get both accounts' OK before launch (they're named on the site), and explain the repost, `#cleared` and `#notverified` rules to them.
- [ ] **A real end-to-end test on Bluesky** using a throwaway hashtag: post a report from the site, then repost, `#cleared` and `#notverified` it as a trusted source, and check each result on a phone.
- [ ] **Legal review:** a legal clinic reads the know-your-rights text. Confirm the duty counsel number's hours, which I couldn't verify, and which Bill 212 segments the map highlights.
- [ ] **Domain and deploy:** set `SITE_URL` (and `TIPS_EMAIL` if wanted), then run `npm run legacy:release` and upload `legacy/dist/`.

**Known issues:**
- [ ] **Traffic camera links reported as not working reliably.** I couldn't reproduce it. Opening a shared `/cam/…` link, tapping a camera tile, "Show on map", and tapping a camera on the map then "Open larger" all worked in Chrome and iOS Safari. The City's images load with or without a referrer. **To fix it we need a repro:** which link, which device and browser, and what happens instead. Please open an issue.
- [ ] **Not tested on a physical Android phone,** or on a mid-range phone over mobile data.
- [ ] **Camera "Updated" time** shows when the page last refreshed, not when the City captured the image. The capture time is printed on each image, but the label could be clearer.

**Risks to accept or watch:**
- **Bluesky search:** Bluesky could close logged-out search. Unverified reports would disappear, but verified ones keep working.
- **Removal stretches depend on the City's wording.** The Worker picks up permits whose description sounds like lane removal. Someone should glance at `review` in `/api/status` now and then for work it missed. Hand-entered `ACTIVE_WORKS` still work for anything the City doesn't list.
- **The removal timeline** in `legacy/site/content/info/removals.md` needs updating as the court case moves (Cycle Toronto is seeking leave to appeal to the Supreme Court of Canada).

**Want to help?** Run it locally in one command (below), try to break it, and open an issue. [CONTRIBUTING.md](CONTRIBUTING.md) covers setup, testing on phones and forking.

---

A lightweight, mobile-first static site with three tabs:

| Tab | What's on it |
|---|---|
| **Get involved** (landing page) | Email list, Signal group, donations, key dates, and how to check whether a closed bike lane is just City work |
| **Map** | The bike lanes at risk and City traffic cameras. With `SHOW_LIVE: true` in `config.js`, also verified crew locations from Bluesky, removal work, an unverified toggle and a ＋ Report crew button |
| **Rights & info** | Duty counsel number, know-your-rights, legal help, a timeline of the removals, and how verification works |

**Phones** get a bottom tab bar, a pull-up crew list and full-screen sheets. **Desktop (900px and wider)** gets its own layout:
- tabs move into the header
- the map gets a docked sidebar, where hovering a report highlights its marker and clicking it flies the map there
- Rights & info keeps the emergency number and legal contacts in a sticky left column
- the report form is two columns

There are **no accounts, no RSVPs, no backend and no database.** Everything is plain files you can host anywhere for free.

**Run it locally** (Node 20+, nothing to install):
```
npm run legacy:dev        # then open http://localhost:8000/?demo
npm run legacy:check      # automated checks
```
Forking it, testing on a phone, or contributing? See [CONTRIBUTING.md](CONTRIBUTING.md). **Changing the site's words?** See [CONTENT.md](CONTENT.md): they're plain Markdown files in `legacy/site/content/`, no code needed.

**The map is self-hosted.** There are no map tiles and no third-party map servers. Every street in Toronto, the lake, rivers, rail and the full cycling network ship as two small files (about 250 KB gzipped). They're downloaded once and cached, and zooming and panning after that cost no data. The old tile map spent about 700 KB on its first screen alone. No outside server sees which streets visitors are looking at.

```
legacy/site/
  index.html            page structure only, with a placeholder for each section of text
  content/*.md          all the words: Get involved, rights, legal help, removal timeline (see CONTENT.md)
  css/*.css             mobile-first styles, light + dark, one file per area
  js/main.js            starts the page; js/router.js does tabs and deep links
  js/map/*.js           map, reports, removal work, cameras, the report list; vector-map.js is the SVG map
  js/live.js            reads /api/status (falls back to Bluesky directly), only when SHOW_LIVE is on
  js/content/*.js       renders content/*.md safely (and the checks run the same parser)
  js/shared/*.js        Bluesky reader and post parsing, shared by the site, the Worker and the checks
  basemap/core.json     main roads, collectors, water, rail, cycling network (~89 KB gzipped, drawn first)
  basemap/streets.json  local streets (~166 KB gzipped, loads right after)
  config.js             ← settings
  cameras.json          snapshot of the City's traffic camera list (images load live)
  icon.svg, *.png, manifest.webmanifest   app icons and home-screen install
  og.jpg                link-preview image (drawn from the real map)
  _headers              security and caching headers for Netlify / Cloudflare Pages
worker/index.js                  Cloudflare Worker: timers, KV, /api/status
worker/permits.js                City road restrictions → removal permits on the Bill 212 streets (tested)
wrangler.jsonc                   Worker settings: name, site folder, timers, KV
legacy/tools/serve.mjs           local dev server (`npm run legacy:dev`), no dependencies
legacy/tools/check.mjs           pre-deploy checks: runs the site's own code under Node, no dependencies
legacy/tools/release.mjs         checks, then builds legacy/dist/ with content-hashed asset URLs
legacy/tools/make-images.mjs     re-renders og.jpg and the PNG icons (needs Chrome)
legacy/tools/update-cameras.py   refreshes cameras.json from Toronto Open Data
legacy/tools/build-basemap.py    rebuilds basemap/*.json from Toronto Open Data (Centreline + Cycling Network)
```

## How submissions work
Submissions go through Bluesky, so the site never stores anything:

- **Report a crew:** ＋ Report crew → fill in the form → **Post on Bluesky**. The form opens the Bluesky composer with the text filled in, and the person adds photos or video there.
- **No Bluesky account?** Set `TIPS_EMAIL` and an "Email tip" button appears. Trusted sources re-post those tips themselves.

## Verification (trusted sources)
Only the handles listed in `TRUSTED_SOURCES` in `config.js` can verify. On Bluesky:

| Trusted source does | Result |
|---|---|
| Reposts the post | **Verified** |
| Quote-posts it with a note | **Verified**, and the note is shown |
| Quote-posts it with `#cleared` | **Cleared** (crew gone) |
| Quote-posts it with `#notverified` | Hidden from the unverified list |
| Posts their own report with the hashtag | **Verified**. Quote or link the original (news, video) as evidence |

Unverified items are hidden unless a visitor taps **Unverified**. Crew sightings expire 36 hours after their time (set in `config.js`).

## Sharing
- **Share** in the header uses the phone's native share sheet, or copies the link on desktop.
- Each tab is its own page: `/` (Get involved), `/map`, `/info`. Sections have links too: `/info#legal-help`, `/#volunteer`.
- Every crew report, stretch of work and camera has its own link: `/map/<id>`, `/cam/8052`.
- Old links from before these paths (`#map`, `#info/removals`, `#cam/8052`) still work: the page rewrites them.
- Add `?demo` to any URL to see sample data.
- How it works: the server answers every page path with `index.html` (Cloudflare's single-page-app mode, set in `wrangler.jsonc`), and `legacy/site/js/router.js` shows the right tab. Switching tabs doesn't reload the page.

## Launch checklist
1. **Trusted sources:** confirm the accounts in `TRUSTED_SOURCES` have agreed, and know how reposts and the `#cleared` / `#notverified` tags work.
2. **End-to-end test** on a throwaway hashtag (change `HASHTAG`): post a report from the site, have a trusted source repost, quote-post with `#cleared` and with `#notverified`, and check each result on a phone. Then switch the hashtag back.
3. **Review:** a legal clinic reads the know-your-rights text; confirm phone numbers and the Bill 212 lanes highlighted on the map.
4. **Domain:** set `SITE_URL` in `config.js` (and `TIPS_EMAIL` if you want email tips), then run `node legacy/tools/make-images.mjs` if you changed the name or the works.
5. **Release:** `node legacy/tools/release.mjs` and upload `legacy/dist/`.

## Release and host (all free)
```
node legacy/tools/release.mjs        # runs every check, then builds legacy/dist/
```
The release stops if anything fails, including having no trusted sources (use `--allow-no-trusted-sources` for a soft launch). It stamps every file URL with a content hash, so visitors never get stale code after an update. No manual version bumps needed.

- **How the live site is hosted:** torontobikelanewatch.com is the Cloudflare Worker `bikelanewatchto`, connected to this GitHub repo. Every push to `main` runs `npx wrangler deploy`, which reads `wrangler.jsonc` and serves `legacy/site/` as-is (not `legacy/dist/`), plus the Worker code. See [The Worker](#the-worker-self-updating-data).
- **Netlify Drop or Cloudflare Pages:** drag the `legacy/dist/` folder onto the page. Both apply `_headers` automatically. Cloudflare Pages serves `index.html` for `/map` and `/info` on its own; on Netlify, add a `_redirects` file to `legacy/dist/` with the line `/*  /index.html  200`.
- **GitHub Pages:** publish `legacy/dist/`, on its own domain (the site's paths start at `/`, so it can't live under `user.github.io/repo/`). GitHub Pages can't answer `/map` or `/info` with `index.html`, so only `/` works directly there; the tabs still work once the page is open. The security policy lives in `index.html`, so it still applies; the caching headers don't.
- **Preview locally:** `npm run legacy:dev`, and add `?demo` to see sample data. (A plain static server like `python3 -m http.server` works for `/` only.) `npm run legacy:preview` serves the exact release build. Demo mode shows a striped "SAMPLE DATA" banner so it can't pass for real reports.

`node legacy/tools/check.mjs` on its own runs the checks: post parsing (including Bluesky's shortened links), Toronto time across daylight saving, stream detection, link sanitising, offline intersections, that every active-works entry can be placed, file-size budgets, no inline scripts, and that the security policy allows every outside service the code calls.

## The Worker (self-updating data)
`worker/index.js` runs on Cloudflare on two timers (set in `wrangler.jsonc`):

| Timer | Job |
|---|---|
| every 3 min | Reads Bluesky (the same code as the site, `legacy/site/js/shared/bsky.js`) and saves the reports and trusted sources |
| every 15 min | Downloads the City's [road restrictions](https://open.toronto.ca/dataset/road-restrictions/) (~4 MB), keeps permits on the Bill 212 streets whose description matches lane removal wording (`worker/permits.js`), and saves them |

Results go into Cloudflare KV (binding `STATUS`, created automatically on the first deploy). `GET /api/status` returns them, cached for a minute. The site reads that file. If it's missing or more than 20 minutes old, the site reads Bluesky directly, as it always did.

**Check it's working:** open https://torontobikelanewatch.com/api/status.
- `bluesky.checked` and `permits.checked` should be within the last 15 and 60 minutes.
- `errors` lists the last failure per job, if any.
- `permits.data.review` lists other high-impact permits on those streets that didn't match the removal wording. Glance at it now and then: if the City words a later phase differently, it shows up there first. Add it to `ACTIVE_WORKS`, or add the wording to `REMOVAL` in `worker/permits.js`.
- `permits.data.cityWork` is every other current permit on those streets (water mains, utilities, repaving…). The map shows them as dashed purple "City work" lines in the City's own words, so people who see a closed lane can check what it is. It's shown whether or not crew reports are on.

**Known risk:** `secure.toronto.ca`, which serves the road restrictions, sends an incomplete certificate chain. Browsers, curl and Node accept it, but the local Workers runtime (`wrangler dev`) refuses it. If production does too, `errors.permits` will say so, and permits won't update until we fetch the feed another way.

**Free plan limits** (Workers Free): 10 ms of CPU per timer run, and 1,000 KV writes a day. The permit scan reads only the records on our streets instead of parsing all 4 MB, which takes about 3–7 ms. The Worker only writes when something changed, plus a heartbeat (Bluesky every 15 min, permits every hour). If Cloudflare's logs show "exceeded CPU", the Workers Paid plan ($5/month) raises the limit to 30 seconds.

**Run it locally:** `npm run dev:worker`, then trigger the timers with `curl "http://localhost:8787/__scheduled?cron=*/3+*+*+*+*"` (Bluesky) and `curl "http://localhost:8787/__scheduled?cron=*/15+*+*+*+*"` (permits). Because of the certificate problem above, point the permit job at a saved copy of the feed: download it with curl, serve the folder (`python3 -m http.server 8792`), and add `--var PERMITS_FEED_URL:http://localhost:8792/rr.json`.

## Active works (removal stretches)
Most removal stretches now come from City permits automatically (above). Each shows as **Removal underway**, **Scheduled** (before its start date) or **Permit ended** (after its end date, or once the City drops it from the feed; kept for 60 days).

To add one by hand, or to add details and a news link to a City permit, edit `ACTIVE_WORKS` in `config.js`. No map rebuild is needed:
```js
{ street: 'Bloor St W', from: 'Clissold Rd', to: 'Royal York Rd', title: '…', start: '2026-10-13', end: '', details: '…', source: 'https://…' }
```
The site finds the street between the two cross streets and draws a yellow-and-black hazard stripe. It also adds a card at the top of the list, includes the stretch in "Near crews" cameras, and gives it a shareable link (`#map/works-1`). Entries disappear after `end` (YYYY-MM-DD). Use the City's street names, such as `Rd`, `Ave` and `St W`. `node legacy/tools/check.mjs` fails if a cross street can't be found, and prints the stretch's length so you can sanity-check it.

## The map
- **Yellow-and-black stripe:** removal underway (City permit or `ACTIVE_WORKS`). Faded: scheduled. Grey dots: the permit has ended.
- **Bright green with a glow:** the bike lanes the province plans to remove (its Sept 2026 RFP): the whole Bloor bikeway from Etobicoke to Castle Frank Rd, the Yonge cycle track up to Davisville, and Avenue Rd, Queen's Park and University Ave from Davenport Rd to Wellington St. Thin green: the rest of the cycling network. Dashed green: trails.
- **Live layers are off for now** (`SHOW_LIVE: false` in `config.js`): no crew reports or removal stretches, so regular City closures don't look like removals. `?demo` always shows them.
- The `threatened()` function in `legacy/tools/build-basemap.py` sets which segments are highlighted. Edit it if the scope changes, then rebuild.
- Street labels appear as you zoom in: highways and arterials first, then collectors, then local streets.
- **Intersections are found offline.** "Bloor & Spadina" or "University and College" is matched against the street data in the browser. Only plain street addresses fall back to OpenStreetMap's Nominatim.
- The ◎ button shows your own location. It stays on your device.

## Keep it current
- `python3 legacy/tools/build-basemap.py` rebuilds the basemap (it downloads about 97 MB of City data into a temp folder). The release script versions it automatically.
- `python3 legacy/tools/update-cameras.py` refreshes the camera list. The City updates it rarely, and camera images are always live.
- The removal timeline (`legacy/site/content/info/removals.md`) and key dates (`legacy/site/content/involved/key-dates.md`) were last reviewed Oct 29, 2026. Update them as the case moves, and change `updated:` at the top of each file when you do.
- Have a legal clinic look over the know-your-rights text, and re-check phone numbers now and then.

## Notes
- **Livestreams are parked.** The old Live tab (community livestreams + a traffic camera wall) lives on the `feature/live-tab` branch. `js/shared/core.js` still parses stream posts, but the site drops them for now.
- Nominatim is only used when someone types a street address rather than an intersection, which keeps its traffic low.
- Moderation guideline: don't verify posts that identify individual workers or show their faces.
- Tested in Chrome (phone and desktop sizes) and in iOS Safari on an iPhone simulator: pinch, pan, tap targets, deep links, camera tiles. Not yet tested on a physical Android phone.

## License
Code and text: [MIT](LICENSE). City of Toronto data (map, bike network, traffic cameras) stays under the Open Government Licence – Toronto. See [NOTICE.md](NOTICE.md), which also asks forks to use their own name and trusted sources.
