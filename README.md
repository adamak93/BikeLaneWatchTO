# Bike Lane Watch TO

> **Version 3 (in progress, branch `v3`):** the same site, rebuilt in React and TypeScript, with tests on the code. What changed and why is under [What's new in v3](#whats-new-in-v3). The live site still runs v1 from `main` until v3 is merged.

A lightweight, mobile-first site to help keep Toronto's bike lanes, with three tabs:

| Tab | What's on it |
|---|---|
| **Get involved** (landing page) | Email list, Signal group, donations, upcoming events, key dates, and how to check whether a closed bike lane is just City work |
| **Map** | The bike lanes at risk and City work on those streets. With `SHOW_LIVE: true` in `src/config.ts`, also verified crew locations from Bluesky, removal work, an unverified toggle and a ＋ Report crew button |
| **Rights & info** | Duty counsel number, know-your-rights, what to bring, legal help, a timeline of the removals, and how verification works |

**Phones** get a bottom tab bar, a pull-up list and full-screen dialogs. **Desktop (900px and wider)** gets its own layout: tabs in the header, a docked sidebar beside the map (hovering a card highlights its marker, clicking it flies the map there), and a sticky column for the emergency number and legal contacts.

There are **no accounts, no RSVPs and no database.** The words are Markdown files anyone can edit, and the map is self-hosted.

**Run it locally** (Node 22.18+):
```
npm install
npm run dev        # then open http://localhost:8000/?demo
npm test           # the tests
npm run check      # everything CI runs
```
- **Contributing, forking or testing on a phone?** See [CONTRIBUTING.md](CONTRIBUTING.md).
- **New to the code?** [docs/architecture.md](docs/architecture.md) is the map of it.
- **Changing the site's words?** See [CONTENT.md](CONTENT.md). They're plain Markdown files in `content/`, and no code is needed.

## What's new in v3

**The site looks and works the same.** The styling is v1's stylesheet carried over, and screenshots of every tab at phone and desktop sizes match v1. What changed is underneath:

- **React + TypeScript (strict), built with Vite.** Each part of the page is its own component in `src/features/`. Shared state lives in one place (`src/app/App.tsx`), and the data has types (`src/shared/types.ts`), so a change to a shape shows every place it touches.
- **Separate jobs, separate folders.** Pure logic (`src/shared/`, `src/data/`, `src/content/`) is kept apart from React components and from the map renderer. Lint stops code the Worker uses from importing browser or React code.
- **Tests on the code.** 160+ tests with Vitest: every check from v1's `tools/check.mjs`, plus the verification rules, the report form, removal work, routing and old links, and the whole page rendered with sample data. CI runs them, with type checking, lint and formatting, on every push and pull request.
- **Onboarding docs:** [CONTRIBUTING.md](CONTRIBUTING.md) for setup and common changes, [docs/architecture.md](docs/architecture.md) for how it fits together, and a short note at the top of every file on its job.
- **The Worker is TypeScript too,** with the same name, timers, KV and `/api/status` format. Cloudflare now builds the site before deploying (`build` in `wrangler.jsonc`).
- **Content is bundled at build time.** Events no longer need `list.txt`: every file in `content/events/` except the template is an event.
- **Traffic cameras are gone,** as decided on Oct 19. Old `/cam/<id>` links open the map.

## Where things stand

**Built and tested**
- **The site:** three tabs, phone-first, with a separate desktop layout. No accounts, no backend for visitors, no tracking.
- **Self-hosted vector map** of every Toronto street (about 255 KB, cached after the first visit):
  - the full cycling network, with the Bill 212 lanes highlighted
  - offline intersection lookup
  - a hazard stripe for confirmed removal work
- **Updates itself:** a Cloudflare Worker checks Bluesky every 3 minutes and the City's road-restriction permits every 15, and the site reads the result from `/api/status`. Removal permits on the Bill 212 streets appear on the map without anyone editing code. See [The Worker](#the-worker-self-updating-data).
- **Reports** read live from Bluesky (`#TOBikeLaneWatch`), verified when a trusted source reposts them.
- **Rights & info:** Ontario know-your-rights guidance, legal contacts, a removal timeline and a privacy statement.
- **Production setup:** security policy, caching headers, link-preview image and app icons.

**Blockers before turning live reports on** (need people):
- [ ] **Trusted sources:** `TRUSTED_SOURCES` in `src/config.ts` is set to @cycletoronto and @thebikinglawyer. Get both accounts' OK first (they're named on the site), and explain the repost, `#cleared` and `#notverified` rules to them.
- [ ] **A real end-to-end test on Bluesky** using a throwaway hashtag: post a report from the site, then repost, `#cleared` and `#notverified` it as a trusted source, and check each result on a phone.
- [ ] **Legal review:** a legal clinic reads the know-your-rights text. Confirm the duty counsel number's hours and which Bill 212 segments the map highlights.

**Known issues:**
- [ ] **Not tested on a physical Android phone,** or on a mid-range phone over mobile data.

**Risks to accept or watch:**
- **Bluesky search:** Bluesky could close logged-out search. Unverified reports would disappear, but verified ones keep working.
- **Removal stretches depend on the City's wording.** The Worker picks up permits whose description sounds like lane removal. Someone should glance at `review` in `/api/status` now and then for work it missed. Hand-entered `ACTIVE_WORKS` still work for anything the City doesn't list.
- **The removal timeline** in `content/info/removals.md` needs updating as the court case moves.

## How submissions work
Submissions go through Bluesky, so the site never stores anything:

- **Report a crew:** ＋ Report crew → fill in the form → **Post on Bluesky**. The form opens the Bluesky composer with the text filled in, and the person adds photos or video there.
- **No Bluesky account?** Set `TIPS_EMAIL` and an "Email tip" button appears. Trusted sources re-post those tips themselves.

## Verification (trusted sources)
Only the handles listed in `TRUSTED_SOURCES` in `src/config.ts` can verify. On Bluesky:

| Trusted source does | Result |
|---|---|
| Reposts the post | **Verified** |
| Quote-posts it with a note | **Verified**, and the note is shown |
| Quote-posts it with `#cleared` | **Cleared** (crew gone) |
| Quote-posts it with `#notverified` | Hidden from the unverified list |
| Posts their own report with the hashtag | **Verified**. Quote or link the original (news, video) as evidence |

Unverified items are hidden unless a visitor taps **Unverified**. Crew sightings expire 36 hours after their time (set in `src/config.ts`). The tests in `src/shared/bsky.test.ts` cover each row of this table.

## Sharing
- **Share** in the header uses the phone's native share sheet, or copies the link on desktop.
- Each tab is its own page: `/` (Get involved), `/map`, `/info`. Sections have links too: `/info#legal-help`, `/#volunteer`.
- Every crew report, stretch of work and event has its own link: `/map/<id>`.
- Old links still work: `#map`, `#info/removals` and `/cam/8052` are rewritten when the page opens them.
- Add `?demo` to any URL to see sample data, with a striped "SAMPLE DATA" banner so it can't pass for real reports.

## Hosting

**The live site** is the Cloudflare Worker `bikelanewatchto`, connected to this GitHub repo. Every push to `main` runs `npx wrangler deploy`, which reads `wrangler.jsonc`: it builds the site into `dist/` (`npm run build`), then uploads it with the Worker code.

**Switching the live site to v3:** merge `v3` into `main`. Cloudflare installs the dependencies (it sees `package-lock.json`) and the `build` step in `wrangler.jsonc` does the rest; the Worker's name, KV and timers are unchanged. After the first deploy, check that the site loads and that `/api/status` updates. If the deploy log says `vite: not found`, set the dashboard's Build command to `npm ci`.

**Other hosts (the site without the Worker):** `npm run build` and upload `dist/` to Netlify or Cloudflare Pages, which apply `public/_headers`. Without the Worker, the site reads Bluesky directly. The site's paths start at `/`, so on GitHub Pages it needs its own domain; `.github/workflows/deploy-pages.yml` publishes it there if you opt in.

**Before launch:** set `SITE_URL` in `src/config.ts` (link previews need an absolute image address), and `TIPS_EMAIL` if wanted. Run `npm run images` if you changed the name or the works.

## The Worker (self-updating data)
`src/worker/` runs on Cloudflare on two timers (set in `wrangler.jsonc`):

| Timer | Job |
|---|---|
| every 3 min | Reads Bluesky (the same code as the site, `src/shared/bsky.ts`) and saves the reports and trusted sources |
| every 15 min | Downloads the City's [road restrictions](https://open.toronto.ca/dataset/road-restrictions/) (~4 MB), keeps permits on the Bill 212 streets whose description matches lane removal wording (`src/worker/permits.ts`), and saves them |

Results go into Cloudflare KV (binding `STATUS`, created automatically on the first deploy). `GET /api/status` returns them, cached for a minute. The site reads that. If it's missing or more than 20 minutes old, the site reads Bluesky directly.

**Check it's working:** open https://torontobikelanewatch.com/api/status.
- `bluesky.checked` and `permits.checked` should be within the last 15 and 60 minutes.
- `errors` lists the last failure per job, if any.
- `permits.data.review` lists other high-impact permits on those streets that didn't match the removal wording. Glance at it now and then: if the City words a later phase differently, it shows up there first. Add it to `ACTIVE_WORKS`, or add the wording to `REMOVAL` in `src/worker/permits.ts` (with a test).
- `permits.data.cityWork` is every other current permit on those streets (water mains, utilities, repaving…). The map shows them as dashed purple "City work" lines in the City's own words, whether or not crew reports are on.

**Known risk:** `secure.toronto.ca` sends an incomplete certificate chain. Browsers, curl, Node and production Cloudflare accept it, but the local Workers runtime (`wrangler dev`) refuses it.

**Free plan limits** (Workers Free): 10 ms of CPU per timer run, and 1,000 KV writes a day. The permit scan reads only the records on our streets instead of parsing all 4 MB (a test keeps it fast). The Worker only writes when something changed, plus a heartbeat (Bluesky every 15 min, permits every hour).

**Run it locally:** `npm run dev:worker`, then trigger the timers with `curl "http://localhost:8787/cdn-cgi/handler/scheduled?cron=*/3+*+*+*+*"` (Bluesky) or `cron=*/15+*+*+*+*` (permits), and open http://localhost:8787/api/status. Because of the certificate problem above, point the permit job at a saved copy of the feed: download it with curl, serve the folder (`python3 -m http.server 8792`), and add `--var PERMITS_FEED_URL:http://localhost:8792/rr.json`. To see live City permits in the site without the Worker, `npm run dev:permits` is simpler.

## Active works (removal stretches)
Most removal stretches come from City permits automatically. Each shows as **Removal underway**, **Scheduled** (before its start date) or **Permit ended** (after its end date, or once the City drops it from the feed; kept for 60 days).

To add one by hand, or to add details and a news link to a City permit, edit `ACTIVE_WORKS` in `src/config.ts`. No map rebuild is needed:
```ts
{ street: 'Bloor St W', from: 'Clissold Rd', to: 'Royal York Rd', title: '…', start: '2026-10-13', end: '', details: '…', source: 'https://…' }
```
The site finds the street between the two cross streets and draws a yellow-and-black hazard stripe, with a card in the list and a shareable link (`/map/works-1`). Entries disappear after `end` (YYYY-MM-DD). Use the City's street names, such as `Rd`, `Ave` and `St W`. The tests fail if a cross street can't be found.

## The map
- **Yellow-and-black stripe:** removal underway (City permit or `ACTIVE_WORKS`). Faded: scheduled. Grey dots: the permit has ended.
- **Bright green with a glow:** the bike lanes the province plans to remove (its Sept 2026 RFP). Thin green: the rest of the cycling network. Dashed green: trails.
- **Dashed purple:** other City work on those streets, from the City's permits.
- **Live layers are off for now** (`SHOW_LIVE: false`): no crew reports or removal stretches, so regular City closures don't look like removals. `?demo` always shows them.
- The `threatened()` function in `tools/build-basemap.py` sets which segments are highlighted. Edit it if the scope changes, then rebuild with `npm run data:basemap`.
- **Intersections are found offline.** "Bloor & Spadina" is matched against the street data in the browser. Only plain street addresses fall back to OpenStreetMap's Nominatim.
- The ◎ button shows your own location. It stays on your device.

## Keep it current
- `npm run data:basemap` rebuilds the basemap (it downloads about 97 MB of City data into a temp folder). The build versions it automatically.
- The removal timeline (`content/info/removals.md`) and key dates (`content/involved/key-dates.md`): update them as the case moves, and change `updated:` at the top of each file when you do.
- Have a legal clinic look over the know-your-rights text, and re-check phone numbers now and then.

## Notes
- **Livestreams are parked.** `src/shared/core.ts` still recognizes stream posts, but the site drops them for now.
- Moderation guideline: don't verify posts that identify individual workers or show their faces.

## License
Code and text: [MIT](LICENSE). City of Toronto data (map, bike network, permits) stays under the Open Government Licence – Toronto. See [NOTICE.md](NOTICE.md), which also asks forks to use their own name and trusted sources.
