# Bike Lane Watch TO

> **Status (Nov 12, 2026): live at [torontobikelanewatch.com](https://torontobikelanewatch.com).** The site runs end to end on live data and passes its automated checks. A few things need people, not code. See **[What's left](#whats-left)** below.

### Where things stand

**Built and tested**
- **The site:** a three-tab, phone-first web app (Get involved, Map, Rights & info) with a separate desktop layout. No accounts, no database, no tracking.
- **Self-hosted vector map** of every Toronto street (about 255 KB, cached after the first visit):
  - the full cycling network, with the Bill 212 lanes highlighted
  - offline intersection lookup
  - a hazard stripe for confirmed removal work (currently Bloor St W, Clissold Rd to Royal York Rd)
- **Updates itself:** a Cloudflare Worker checks Bluesky every 3 minutes and the City's road-restriction permits every 15, and the site reads the result from `/api/status`. Removal permits on the Bill 212 streets appear on the map without anyone editing code. See [The Worker](#the-worker-self-updating-data).
- **Reports** read live from Bluesky (`#TOBikeLaneWatch`), verified when a trusted source reposts them. The read path was tested against real posts; posting still needs a real end-to-end test (see below).
- **City of Toronto traffic cameras:** all 336, sorted by distance from active crews and works.
- **Rights & info:** Ontario know-your-rights guidance, legal contacts, a removal timeline and a privacy statement.
- **Events:** rides, rallies and talks get a card, a map pin and a banner, and disappear by themselves when they end.
- **Production setup:** security policy, caching headers, link-preview image, app icons, and checks that run on every push.

### What's left

**Blockers** (need people):
- [ ] **Trusted sources:** `TRUSTED_SOURCES` in `src/constants/config.ts` is set to @cycletoronto and @thebikinglawyer. Get both accounts' OK (they're named on the site), and explain the repost, `#cleared` and `#notverified` rules to them.
- [ ] **A real end-to-end test on Bluesky** using a throwaway hashtag: post a report from the site, then repost, `#cleared` and `#notverified` it as a trusted source, and check each result on a phone.
- [ ] **Legal review:** a legal clinic reads the know-your-rights text. Confirm the duty counsel number's hours, which I couldn't verify, and which Bill 212 segments the map highlights.
- [ ] **Tips by email** (optional): set `TIPS_EMAIL` if people without Bluesky should be able to send tips.

**Known issues:**
- [ ] **Traffic camera links reported as not working reliably.** I couldn't reproduce it. Opening a shared `/cam/…` link, tapping a camera tile, "Show on map", and tapping a camera on the map then "Open larger" all worked in Chrome and iOS Safari. The City's images load with or without a referrer. **To fix it we need a repro:** which link, which device and browser, and what happens instead. Please open an issue.
- [ ] **Not tested on a physical Android phone,** or on a mid-range phone over mobile data.
- [ ] **Camera "Updated" time** shows when the page last refreshed, not when the City captured the image. The capture time is printed on each image, but the label could be clearer.

**Risks to accept or watch:**
- **Bluesky search:** Bluesky could close logged-out search. Unverified reports would disappear, but verified ones keep working.
- **Removal stretches depend on the City's wording.** The Worker picks up permits whose description sounds like lane removal. Someone should glance at `review` in `/api/status` now and then for work it missed. Hand-entered `ACTIVE_WORKS` still work for anything the City doesn't list.
- **The removal timeline** in `src/content/info/06-removals.timeline.md` needs updating as the court case moves (Cycle Toronto is seeking leave to appeal to the Supreme Court of Canada).

**Want to help?** Run it locally (below), try to break it, and open an issue. [CONTRIBUTING.md](CONTRIBUTING.md) covers setup, testing on phones and forking.

---

A lightweight, mobile-first web app with three tabs:

| Tab | What's on it |
|---|---|
| **Get involved** (landing page) | Upcoming events, email list, Signal group, donations, key dates, and how to check whether a closed bike lane is just City work |
| **Map** | The bike lanes at risk, City work and City traffic cameras. With `SHOW_LIVE: true` in `config.ts`, also verified crew locations from Bluesky, removal work, an unverified toggle and a ＋ Report crew button |
| **Rights & info** | Duty counsel number, know-your-rights, legal help, a timeline of the removals, and how verification works |

**Phones** get a bottom tab bar, a pull-up crew list and full-screen sheets. **Desktop (900px and wider)** gets its own layout:
- tabs move into the header
- the map gets a docked sidebar, where hovering a report highlights its marker and clicking it flies the map there
- Rights & info keeps the emergency number and legal contacts in a sticky left column
- the report form is two columns

There are **no accounts, no RSVPs and no database.** The site is built into plain files (`dist/`) that can be hosted anywhere; a small Cloudflare Worker keeps the live data fresh.

**Run it locally** (Node 22.12+):
```
npm install
npm run dev               # then open http://localhost:5173/?demo
npm run check             # automated checks
```
Forking it, testing on a phone, or contributing? See [CONTRIBUTING.md](CONTRIBUTING.md). **Changing the site's words?** See [CONTENT.md](CONTENT.md): they're plain Markdown files in `src/content/`, no code needed.

**The map is self-hosted.** There are no map tiles and no third-party map servers. Every street in Toronto, the lake, rivers, rail and the full cycling network ship as two small files (about 250 KB gzipped). They're downloaded once and cached, and zooming and panning after that cost no data. No outside server sees which streets visitors are looking at.

It's a React + TypeScript app built with Vite:

```
index.html                 the page shell (head, link-preview tags); the app fills <div id="root">
src/
  main.tsx, App.tsx        starts the app; App.tsx lists the pages (/, /map, /info, /cam/<id>)
  pages/                   Get involved and Rights & info: which content file goes where
  components/              layout (header, tabs, banners), map (map, list, layers, dialogs), cards, content, ui
  content/*.md             all the words: Get involved, rights, legal help, removal timeline, events (see CONTENT.md)
  constants/config.ts      ← settings: hashtag, trusted sources, live reports on/off, active works, map centre
  lib/vector-map/          the self-hosted SVG map: drawing, gestures, labels, markers, offline intersections
  lib/bluesky/             Bluesky reader and post parsing, shared by the app and the Worker
  lib/markdown/            the content parser and each layout's rules (the checks use them too)
  hooks/, services/        live data (/api/status, falling back to Bluesky), cameras, events, geocoding, ?demo
  styles/*.css             mobile-first styles, light + dark, one file per area
public/                    copied into the build as-is
  basemap/core.json        main roads, collectors, water, rail, cycling network (~89 KB gzipped, drawn first)
  basemap/streets.json     local streets (~166 KB gzipped, loads right after)
  cameras.json             snapshot of the City's traffic camera list (images load live)
  media/                   photos used by the content files
  icon.svg, *.png, manifest.webmanifest   app icons and home-screen install
  og.jpg                   link-preview image (drawn from the real map)
  _headers                 security and caching headers for Cloudflare (and Netlify)
tests/                     the checks (`npm run check`)
worker/index.js            Cloudflare Worker: timers, KV, /api/status
worker/permits.js          City road restrictions → removal permits on the Bill 212 streets (tested)
wrangler.jsonc             Worker settings: name, build, site folder (dist/), timers, KV
vite.config.ts             build settings, including the Content-Security-Policy
tools/make-images.mjs      re-renders og.jpg and the PNG icons (needs Chrome)
tools/update-cameras.py    refreshes cameras.json from Toronto Open Data
tools/build-basemap.py     rebuilds basemap/*.json from Toronto Open Data (Centreline + Cycling Network)
tools/dev-permits.ts       `npm run dev:permits`: live City permits on the dev server
```

## How submissions work
Submissions go through Bluesky, so the site never stores anything:

- **Report a crew:** ＋ Report crew → fill in the form → **Post on Bluesky**. The form opens the Bluesky composer with the text filled in, and the person adds photos or video there.
- **No Bluesky account?** Set `TIPS_EMAIL` and an "Email tip" button appears. Trusted sources re-post those tips themselves.

## Verification (trusted sources)
Only the handles listed in `TRUSTED_SOURCES` in `config.ts` can verify. On Bluesky:

| Trusted source does | Result |
|---|---|
| Reposts the post | **Verified** |
| Quote-posts it with a note | **Verified**, and the note is shown |
| Quote-posts it with `#cleared` | **Cleared** (crew gone) |
| Quote-posts it with `#notverified` | Hidden from the unverified list |
| Posts their own report with the hashtag | **Verified**. Quote or link the original (news, video) as evidence |

Unverified items are hidden unless a visitor taps **Unverified**. Crew sightings expire 36 hours after their time (`EXPIRE_HOURS` in `config.ts`).

## Sharing
- **Share** in the header uses the phone's native share sheet, or copies the link on desktop.
- Each tab is its own page: `/` (Get involved), `/map`, `/info`. Sections have links too: `/info#legal-help`, `/#volunteer`.
- Every crew report, stretch of work and camera has its own link: `/map/<id>`, `/cam/8052`.
- Old links from before these paths (`#map`, `#info/removals`, `#cam/8052`) still work: the page rewrites them.
- Add `?demo` to any URL to see sample data.
- How it works: the server answers every page path with `index.html` (Cloudflare's single-page-app mode, set in `wrangler.jsonc`), and the app's router (`src/App.tsx`) shows the right page. Switching tabs doesn't reload the page.

## Build and deploy
```
npm run build             # type-checks, then builds the site into dist/
npm run check:build       # builds, then runs every check, including the ones on the build output
npm run preview           # serves dist/ locally, as it will be deployed
```
`dist/` is generated (and not committed). Every file in `dist/assets/` has a hash of its contents in its name, so visitors never get stale code after an update. No manual version bumps needed.

- **How the live site is hosted:** torontobikelanewatch.com is the Cloudflare Worker `bikelanewatchto`, connected to this GitHub repo. Every push to `main` runs `npx wrangler deploy`, which reads `wrangler.jsonc`: it runs `npm run build` first, then serves `dist/` plus the Worker code. If the build fails, the deploy stops and the live site stays as it was. See [The Worker](#the-worker-self-updating-data).
- **GitHub checks:** every push and pull request runs `npm run lint` and `npm run check:build` (`.github/workflows/check.yml`).
- **Other hosts** (for forks): `dist/` is plain files. Netlify and Cloudflare Pages apply `public/_headers` automatically; on Netlify, add a `public/_redirects` file with the line `/*  /index.html  200` so `/map` and `/info` work. On GitHub Pages, use its own domain (the site's paths start at `/`), and only `/` works directly; the tabs still work once the page is open. Without the Worker, the site reads Bluesky directly and shows no City permits.

**The checks** (`npm run check`, in `tests/`): post parsing (including Bluesky's shortened links), Toronto time across daylight saving, stream detection, link sanitising, the Bluesky reader's verification rules, City permits, offline intersections, that every active-works entry and event pin can be placed, every content file's rules, that the Worker's shared code has nothing browser-only, and, on a fresh build, file-size budgets, no inline scripts, and that the security policy allows every outside service the code calls.

## The Worker (self-updating data)
`worker/index.js` runs on Cloudflare on two timers (set in `wrangler.jsonc`):

| Timer | Job |
|---|---|
| every 3 min | Reads the events the site's account (`EVENTS_ACCOUNT`) made on atmo.rsvp, from the account's own server (found through its DID document), and saves them. Also reads Bluesky (the same code as the site, `src/lib/bluesky/`) and saves the reports and trusted sources; that part is skipped while `SHOW_LIVE` is `false`, since nothing reads them then |
| every 15 min | Downloads the City's [road restrictions](https://open.toronto.ca/dataset/road-restrictions/) (~4 MB), keeps permits on the Bill 212 streets whose description matches lane removal wording (`worker/permits.js`), and saves them |

Results go into Cloudflare KV (binding `STATUS`, created automatically on the first deploy). `GET /api/status` returns them, cached for a minute. The site reads that file. If it's missing or more than 20 minutes old, the site reads Bluesky directly (for the atmo.rsvp events: more than 90 minutes old, and it asks `bsky.social`).

The Worker imports `src/constants/config.ts` and `src/lib/bluesky/` straight from the app (Wrangler bundles the TypeScript), so those files and what they import must not use browser-only things like `window` or `document`. A check enforces it.

**Check it's working:** open https://torontobikelanewatch.com/api/status.
- `bluesky.checked` and `permits.checked` should be within the last 15 and 60 minutes. (While `SHOW_LIVE` is `false` the Bluesky job is skipped, so `bluesky` stays at its last run, or is missing.)
- `errors` lists the last failure per job, if any. A failure that keeps happening is re-recorded at most once an hour, so `at` can lag by up to an hour.
- `permits.data.review` lists other high-impact permits on those streets that didn't match the removal wording. Glance at it now and then: if the City words a later phase differently, it shows up there first. Add it to `ACTIVE_WORKS`, or add the wording to `REMOVAL` in `worker/permits.js`.
- `permits.data.cityWork` is every other current permit on those streets (water mains, utilities, repaving…). The map shows them as dashed purple "City work" lines in the City's own words, so people who see a closed lane can check what it is. It's shown whether or not crew reports are on.

**Certificate quirk:** `secure.toronto.ca`, which serves the road restrictions, sends an incomplete certificate chain. Browsers, curl, Node and the deployed Worker accept it, but the local Workers runtime (`wrangler dev`) refuses it.

**Free plan limits** (Workers Free): 10 ms of CPU per timer run, and 1,000 KV writes a day. The permit scan reads only the records on our streets instead of parsing all 4 MB, which takes about 3–7 ms. The Worker only writes when something changed, plus a heartbeat (Bluesky every 15 min, events and permits every hour). A repeating failure is written once an hour, not every run. If Cloudflare's logs show "exceeded CPU", the Workers Paid plan ($5/month) raises the limit to 30 seconds.

**Run it locally:**
- `npm run dev:permits` is the quick way to see City permits: the dev server answers `/api/status` with the live feed, run through `worker/permits.js`.
- `npm run dev:worker` runs the real Worker (builds the site first) on port 8787. Trigger the timers with `curl "http://localhost:8787/__scheduled?cron=*/3+*+*+*+*"` (Bluesky) and `curl "http://localhost:8787/__scheduled?cron=*/15+*+*+*+*"` (permits). Because of the certificate quirk above, point the permit job at a saved copy of the feed: download it with curl, serve the folder (`python3 -m http.server 8792`), and add `-- --var PERMITS_FEED_URL:http://localhost:8792/rr.json`.

## Active works (removal stretches)
Most removal stretches now come from City permits automatically (above). Each shows as **Removal underway**, **Scheduled** (before its start date) or **Permit ended** (after its end date, or once the City drops it from the feed; kept for 60 days).

To add one by hand, or to add details and a news link to a City permit, edit `ACTIVE_WORKS` in `src/constants/config.ts`. No map rebuild is needed:
```ts
{ street: 'Bloor St W', from: 'Clissold Rd', to: 'Royal York Rd', title: '…', start: '2026-10-13', end: '', details: '…', source: 'https://…' }
```
The site finds the street between the two cross streets and draws a yellow-and-black hazard stripe. It also adds a card at the top of the list, includes the stretch in "Near crews" cameras, and gives it a shareable link (`/map/works-1`). Entries disappear after `end` (YYYY-MM-DD). Use the City's street names, such as `Rd`, `Ave` and `St W`. `npm run check` fails if a cross street can't be found, or if the stretch is implausibly short or long. Run `npm run images` afterwards so the link-preview image shows it.

## The map
- **Yellow-and-black stripe:** removal underway (City permit or `ACTIVE_WORKS`). Faded: scheduled. Grey dots: the permit has ended.
- **Red:** the bike lanes the province plans to remove (its Sept 2026 RFP): the whole Bloor bikeway from Etobicoke to Castle Frank Rd, the Yonge cycle track up to Davisville, and Avenue Rd, Queen's Park and University Ave from Davenport Rd to Wellington St. Thin green: the rest of the cycling network. Dashed green: trails.
- **Dashed purple:** other City work on those streets (water mains, utilities, repaving…), grouped in a collapsible "City work" section of the list.
- **Live layers are off for now** (`SHOW_LIVE: false` in `config.ts`): no crew reports or removal stretches, so regular City closures don't look like removals. `?demo` always shows them.
- The `threatened()` function in `tools/build-basemap.py` sets which segments are highlighted. Edit it if the scope changes, then rebuild (and keep the matching list in `worker/permits.js` in step).
- Street labels appear as you zoom in: highways and arterials first, then collectors, then local streets.
- **Intersections are found offline.** "Bloor & Spadina" or "University and College" is matched against the street data in the browser. Only plain street addresses fall back to OpenStreetMap's Nominatim.
- The ◎ button shows your own location. It stays on your device.

## Keep it current
- `npm run data:basemap` rebuilds the basemap (it downloads about 97 MB of City data into a temp folder). Then change `BASEMAP_VERSION` in `src/constants/map.ts` so browsers fetch the new files, and run `npm run images`.
- `npm run data:cameras` refreshes the camera list. The City updates it rarely, and camera images are always live.
- The removal timeline (`src/content/info/06-removals.timeline.md`) and key dates (`src/content/involved/06-key-dates.timeline.md`) were last reviewed Oct 29, 2026. Update them as the case moves, and change `updated:` at the top of each file when you do.
- Delete events after they end: `npm run check` lists the ones that can go.
- Have a legal clinic look over the know-your-rights text, and re-check phone numbers now and then.

## Notes
- **Livestreams are parked.** The old Live tab (community livestreams + a traffic camera wall) lives on the `feature/live-tab` branch. `src/lib/bluesky/streams.ts` still recognises stream posts, but the site drops them for now.
- Nominatim is only used when someone types a street address rather than an intersection, which keeps its traffic low.
- Moderation guideline: don't verify posts that identify individual workers or show their faces.
- Tested in Chrome (phone and desktop sizes) and in iOS Safari on an iPhone simulator: pinch, pan, tap targets, deep links, camera tiles. Not yet tested on a physical Android phone.

## License
Code and text: [MIT](LICENSE). City of Toronto data (map, bike network, traffic cameras) stays under the Open Government Licence – Toronto. See [NOTICE.md](NOTICE.md), which also asks forks to use their own name and trusted sources.
