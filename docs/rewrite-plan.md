# v2 rewrite plan: React + TypeScript

Status: **built, not yet reviewed (Oct 27, 2026).** All slices up to the final pass are done on the `v2` branch, uncommitted, and `npm run check` and `npm run test:e2e` pass. What changed from this plan during the build is listed under [Changes made during the build](#changes-made-during-the-build); open decisions are in the [accuracy audit](accuracy-audit.md).

## Goals

1. **Accurate information about the bike lanes.** Every stretch, report and date on the site says where it came from and when it was last checked, and nothing claims more than its source does. The current site isn't accurate enough; v2 fixes that.
2. **Easy to work on.** Rebuild as a Vite + React + TypeScript app with tests on every pull request. The project is going open source, so a stranger with React experience should be able to open the repo, run one command and make a small UI change on day one.

**Scope: today's features, rebuilt, with the accuracy fixes in this plan. Nothing more.** The visual redesign comes later, on top of v2. Anything else that changes how the site looks or behaves is out of scope unless it's listed under intended differences.

## Decisions

| Decision | Why |
|---|---|
| Accuracy fixes go into v2, not the live site | Decided. The live site stays as it is until cutover. |
| Four sources of truth: City permits, the Ministry of Transportation (MTO), organizers, and posts from the trusted Bluesky accounts | Decided. Everything else is shown as unverified or not at all. See [Accuracy](#accuracy). |
| React (not Preact) | Contributors know it. The ~45 KB gzipped cost is accepted. |
| Strict TypeScript everywhere | Most bugs here live at data boundaries: Bluesky posts, `/api/status`, City permits. Types make those shapes explicit, and make it impossible to show something without a source. Pinned to TypeScript 6.0 because typescript-eslint doesn't support 7 yet. |
| Today's features first, redesign later | One change at a time keeps the rewrite reviewable and lets us compare old and new side by side. |
| The map is ported, not rewritten | The SVG renderer works and has its own rework planned. v2 puts it behind one component so that rework stays self-contained. |
| No state library, no router library | One polled endpoint and a few hash routes don't need Redux or React Router. A small context and a `useHashRoute` hook cover it. |
| CSS Modules per component, plus one global stylesheet for tokens and map styles | Scoped styles mean contributors can change one component without breaking another. Visual design stays identical to today's `styles.css`. |
| Info tab text and hand-entered works live in Markdown files | Non-developers (organizers, legal reviewers) edit them without touching code. |
| Same Cloudflare Worker and KV, ported to TypeScript; `/api/status` gains source information | The backend's structure works. The production Worker stays on v1 until cutover, so v2 can change the payload freely. |
| Traffic cameras are dropped | Back-burnered until there's more information. v2 focuses on the bike lanes themselves. Old `#cam/<id>` links redirect to the map. |

## Accuracy

### Sources of truth

| Source | How it gets onto the site | What it can claim |
|---|---|---|
| **City of Toronto permits** | Automatic: the Worker reads the road-restrictions feed every 15 min | "The City has issued a permit for this work, from this date to this date." Not that crews are there today. |
| **Ministry of Transportation (MTO)** | Hand-entered by organizers from MTO notices, with a link. Automatic only if the audit finds a machine-readable feed that covers these streets | "MTO says this work is planned or under way." |
| **Organizers** | Hand-entered | "Organizers confirm this." |
| **Trusted Bluesky accounts** (`TRUSTED_SOURCES`, listed on the site) | Automatic: their posts and reposts with the hashtag, read every 3 min | "Confirmed on site by @account at this time." |

Posts from anyone else with the hashtag are **community reports**. They're shown in the list and on the map with a clear "Unverified" tag, not hidden, so the list stays populated. Today's "Unverified" toggle goes away.

**How long a report counts:** today a crew sighting stays up for 36 hours (`EXPIRE_HOURS`), which is far too long for crews that move within a day. v2 uses a much shorter window, set in config. The exact number is decided during the audit.

### Status words say only what the source says

Today a permit whose dates include today is shown as "🚧 Removal underway", which claims more than a permit knows. v2 ties each status to its source:

As built (`src/shared/sources.ts`). For stretches of work:

| Status | Means |
|---|---|
| **Removal confirmed underway** | Organizers say work is happening, within the dates they gave |
| **MTO says work is underway** | An MTO notice, within its dates |
| **City permit active** | A City permit's dates include today. Nobody has confirmed crews are there |
| **Scheduled** | Any source, before its start date |
| **Ended** | Past the end date, or the City dropped the permit |

For crew reports: **Confirmed on site** (a trusted account confirmed it), **Upcoming** (confirmed, about a future time), **Unverified report**, **Cleared**.

A stretch can have several sources at once, such as a City permit plus an MTO notice. Its card lists each one with its dates and link, and the strongest one sets the status.

### Every claim has a source and a date

- **In the data:** every report and works stretch carries a list of sources, each with its kind, link, the date the source made the claim, and when we last checked it. The types make a source required, so nothing reaches the map without one.
- **Hand-entered works** (today's `ACTIVE_WORKS` in `config.js`) move to `content/works/`, one Markdown file per stretch. The top of the file holds street, from, to, source (`mto` or `organizers`), link, start, end and the date it was last confirmed; the body holds the details. The content check requires the link, checks that the cross streets can be found on the map, and warns when a confirmation is getting old.
- **The info tab:** every timeline entry needs a source link, and each section shows when it was last reviewed. Both are enforced by the content check.

### Tighter permit matching

Today, any permit on the three streets whose description mentions words like "line marking", "pavement marking" or "reconfiguration" counts as removal work (`REMOVAL` in `worker/permits.js`). Ordinary repainting would match. v2 splits the wording into:

- **strong signals**, which put the permit on the map: line or lane configuration, reconfiguration, conversion, bike lane, cycle track, bikeway, bollards, curb removal
- **weak signals**, which list it under `review` in `/api/status` for a person to check: line or pavement marking, line painting, "cycling" or "bicycle" on their own

The audit's snapshot of the real feed changed this: the real Bloor removal permit says "line marking" *and* "line configuration", so "configuration" is the strong word. Real records from the feed are the test fixtures.

### One definition of the Bill 212 lanes

The at-risk stretches are defined twice today: `threatened()` in `tools/build-basemap.py` (map highlighting) and `CORRIDORS` in `worker/permits.js` (which permits count). v2 keeps them in one file, `shared/corridors.json`, read by both the Worker and the basemap script. Each stretch cites the part of Bill 212 or its regulation that names it, checked during the audit.

### The accuracy audit

Slice 1, before any data code is ported. A written document, `docs/accuracy-audit.md`, and no code:

1. **Your list** of what's wrong on the live site today.
2. **A snapshot of the City feed:** every permit today's rules put on the map or in `review`, with a verdict for each (removal, not removal, unsure).
3. **The Bill 212 stretches** compared with the legal text.
4. **Every hand-written claim** in the info tab and `ACTIVE_WORKS`: still true, and what's the source?
5. **MTO:** is there a machine-readable source (Ontario 511, for example) that covers these streets, or is it always hand-entered from notices?

The result is a list of fixes, each tagged with the slice that makes it.

## Changes made during the build

- **Corridors:** the audit found the law also covers **Avenue Rd and Queen's Park Cres** (since June 2025) and **Bloor St E**, which v1 missed. All three are in `corridors.json`, on the rebuilt map and in the permit scan.
- **Works that can't be placed on the map stay in the list** (without a Map button), instead of disappearing as in v1: the information is still true even if we can't draw it.
- **Permits without an end date** are forgotten 60 days after the City drops them (v1 kept them forever).
- **Relative URLs** (`base: './'`), so a build also works from a subfolder such as a GitHub Pages project site.
- **v1's code is still in the branch** (`site/`, `worker/`, `tools/*.mjs`) for side-by-side comparison (`npm run legacy:dev`), instead of being deleted slice by slice. Delete it before cutover.
- **End-to-end tests run against the production build** in the Workers runtime (`vite preview`), not the dev server. This caught a bug only production had: the Workers runtime refused to start because the Worker's main file had named exports. Fixed, and lint now forbids them there.
- **Not ported yet:** `tools/make-images.mjs` (re-renders the link-preview image and icons with Chrome). The existing images were copied to `public/`.

## Folder layout

```text
src/
  shared/          pure logic used by both the app and the Worker. No DOM, no React.
    core.ts          post parsing, Toronto time, link safety (port of site/core.js)
    bsky.ts          Bluesky reader + verification (port of site/bsky.js)
    works.ts         works status and merging sources for the same stretch
    sources.ts       source kinds, status rules, "strongest source wins"
    corridors.json   the Bill 212 stretches, with citations
    types.ts         Item, Work, Source, StatusPayload: the shapes everything agrees on
    config.ts        site settings (port of site/config.js), typed
  worker/          Cloudflare Worker: timers, KV, /api/status
    index.ts
    permits.ts       (port of worker/permits.js, with the new matching rules)
  app/             app shell: providers, layout, header, tab bar, hash routing, toast
  features/
    map/             <MapView> and the ported VectorMap renderer
    reports/         the sheet/sidebar list: crew cards, works cards, summary, toggle
    report-form/     the "Report a crew" dialog and Bluesky post builder
    info/            Rights & info tab, Markdown rendering, trusted sources list
  lib/             small browser helpers: share, storage, geolocation, geocoding
content/
  info/            Markdown for the Rights & info tab
  works/           Markdown for hand-entered works (MTO and organizers), one file per stretch
public/            files served as-is: map/*.json, icons, og.jpg, manifest, _headers
tools/             basemap and image builders (build-basemap.py reads shared/corridors.json; update-cameras.py not ported)
e2e/               Playwright tests
```

Each feature folder holds its components, hooks, styles and tests together. For example, someone working on the report form opens `features/report-form/` and nothing else.

### Rules every contributor follows

1. **Components render; hooks fetch and hold state; `shared/` and `lib/` hold logic.** A component never calls `fetch` directly.
2. **Logic with branches gets a unit test next to it** (`thing.ts` → `thing.test.ts`). For example: status rules, the sheet summary text, the Bluesky post builder.
3. **Nothing reaches the map or a card without a source.** The types require it; don't work around them.
4. **Nothing from outside is rendered as HTML.** React escapes text by default; `dangerouslySetInnerHTML` is banned by lint. Every outside URL goes through `safeUrl()`.
5. **`shared/` must not import from `app/`, `features/` or `lib/`, or touch `window` or `document`.** The Worker imports it. A lint rule enforces both.
6. **Phone layout first**, desktop changes in the `min-width: 900px` media query, as today.
7. **Never store visitor data, add analytics or require accounts.** Unchanged from v1.

## Tooling

- **Vite** with `@cloudflare/vite-plugin`, so `npm run dev` runs the site and the Worker together. The two-command setup of v1 (`dev` and `dev:worker`) goes away.
- **TypeScript** in strict mode. **ESLint** (typescript-eslint, react-hooks, import boundaries) and **Prettier**. Formatting is never discussed in review.
- **Vitest** for unit and component tests (jsdom for components, node for `shared/` and `worker/`). **React Testing Library** for components.
- **Playwright** for end-to-end tests against `?demo`, at a phone viewport (390×844) and a desktop one (1280×800).
- **GitHub Actions** on every push and PR: typecheck, lint, unit tests, content check, build, build checks, e2e.
- Versions: whatever is current stable when the scaffold slice lands, pinned in the lockfile.

Planned scripts:

```bash
npm run dev          # site + Worker on http://localhost:5173 (add ?demo once demo data lands)
npm test             # Vitest, watch mode locally
npm run test:e2e     # Playwright
npm run check        # typecheck + lint + unit tests + content check + build + build checks (what CI runs)
npm run build        # production build into dist/
```

## Data flow

- The Worker's timers (Bluesky every 3 min, permits every 15 min) save to KV. `GET /api/status` returns the saved data, now with sources on every item.
- Hand-entered works from `content/works/` are built into the app and merged with City permits for the same stretch (same street and cross streets, either order), as today, but each keeps its own source.
- In the app, a `useLiveData` hook polls `/api/status` every `REFRESH_SECONDS` and on returning to the tab. The decision of which data to trust is a **pure function**, so it's unit tested:
  - Bluesky part under 20 min old → use it. Otherwise → read Bluesky from the browser through `shared/bsky.ts`.
  - Permits part under 120 min old → use it. No browser fallback.
  - `?demo` → typed demo data. Its types are the same ones the Worker uses, so demo data can't drift from real data again.
- A small app context holds the shared state that several features need: items, works, trusted sources and the selected item.

## The map boundary

`features/map/vector-map.js` is today's `basemap.js`, **moved without logic changes.** Next to it, a hand-written `vector-map.d.ts` types the parts the app uses: `load`, the constructor, `layer`, `marker`, `polyline`, `fitBounds`, `flyTo`, `findIntersection`, `streetBetween`, and the rest.

`<MapView>` is the only React component that touches it. It takes typed props (items, works, the selected id) and reports back through callbacks (`onSelect`). Popups and tooltips keep using the renderer's built-in HTML popups, with all text escaped.

The later map rework replaces what's inside `features/map/` and keeps the `<MapView>` props. Nothing else in the app should need to change.

## Content in Markdown

Each section of the Rights & info tab is one file in `content/info/`: `emergency.md` (the "write this on your arm" number and the "say this" lines), `legal-help.md`, `get-involved.md`, `rights.md`, `removals.md` (timeline, sources, organizations), `privacy.md`, `disclaimer.md`. Hand-entered works are one file each in `content/works/`. The order and layout are defined in code; the words are in the files.

The Markdown uses a handful of conventions, so editors don't need to write HTML:

| Write this | Shows as |
|---|---|
| `- **Name**: what they do [416-833-6137](tel:+14168336137)` | a contact row with a tap-to-call or link button |
| `1. **Nov 2024** What happened… [Source](https://…)` (numbered list) | a timeline entry with its source |
| `### Before you go` in a file with `accordion: true` at the top | a collapsible section |
| `> Not fully secure. Anyone with the link…` | a highlighted warning box |
| `**bold**`, `*italic*`, `[links](https://…)` | as you'd expect |
| `updated: 2026-10-14` at the top of the file | the "Last reviewed Oct 14, 2026" line |

How it works under the hood:

- **The files are parsed at build time** (remark, inside a small Vite plugin) into typed data. No Markdown library ships to phones, and the page renders as React elements, never raw HTML.
- **Links are limited to `https:`, `tel:` and `mailto:`.**
- **A content check runs in CI** and fails with a plain-English message, for example: *"legal-help.md, item 3: no phone number or link found"* or *"works/bloor-clissold.md: can't find 'Clisold Rd' on Bloor St W"*. A typo can't quietly break the live page.
- Anchor ids that existing links depend on, such as `#info/involved`, are checked to still exist.
- A `CONTENT.md` guide at the repo root explains all of this for non-developers, including how to edit a file in GitHub's web editor and open a pull request.

The exact conventions get finalized in the content slice, with a real editor trying them out.

## Testing: what gets which kind of test

| Layer | Tool | Examples |
|---|---|---|
| `shared/`, `worker/`, `lib/` | Vitest (node) | Every case in today's `tools/check.mjs`: post parsing incl. shortened links, Toronto time across DST, stream detection, link sanitising, the Bluesky reader, permit classification and the 4 MB scan budget. Permit matching against real records from the audit. Status rules for every combination of sources. The Worker's `fetch` and `scheduled` handlers against a fake KV. |
| Map renderer | Vitest (node) | The existing offline intersection checks, and placing every hand-entered stretch. |
| Content | the content check | Every file in `content/` follows its conventions and has the required sources and dates. |
| Components | Vitest + Testing Library | Each card renders each status and its sources correctly; the report form builds the right post text; Markdown content renders contact rows, timeline and accordions. |
| Whole app | Playwright on `?demo` | The feature checklist below, at phone and desktop sizes. |
| Build output | a `check-build` script | CSP covers every outside service the code calls; no inline scripts; size budgets for JS and map data. |

**Rule: every slice adds the tests for what it builds, and CI must be green to merge.** The Playwright suite grows slice by slice until it covers the whole checklist.

## Build and deploy

- Vite hashes JS and CSS filenames, so the hand-bumped `?v=N` numbers go away. Map JSON stays in `public/` with a content hash added to its URL at build time, as `release.mjs` does today.
- `SITE_URL` still fills in `og:url`, `og:image` and the canonical link at build time.
- `_headers`, the manifest, icons and `og.jpg` move to `public/` unchanged.
- **Production keeps running v1 from `main` until cutover.** Before the first push of `v2`, check the Cloudflare dashboard's setting for building non-production branches. If it's on, branch pushes upload preview versions, which is useful for reviewing PRs, but confirm that preview versions don't run the cron timers or write to the production KV.
- The v2 Worker saves under new KV keys, so v1's saved data and v2's never mix.
- Until cutover, the v2 Worker is named `bikelanewatchto-v2` in `wrangler.jsonc`, so an accidental `wrangler deploy` from the branch can't replace the live site, and Cloudflare branch builds for the production Worker fail harmlessly on the name mismatch.

### Cutover

1. The full feature checklist passes in Playwright and on a real iPhone and Android phone, and every fix from the audit is done.
2. Tag the last v1 commit on `main` as `v1-static`.
3. Rename the Worker in `wrangler.jsonc` back to `bikelanewatchto`, merge `v2` into `main`, and change the Cloudflare build settings to `npm ci && npm run build` with deploy command `npx wrangler deploy`.
4. Check `/api/status` and the live site. It returns 503 until the first timer runs (up to 15 min for permits); the app reads Bluesky directly meanwhile. To roll back: revert the merge and restore the old build settings.

## Slices

Work happens on the long-lived `v2` branch. Each slice is its own branch (`v2-scaffold`, `v2-core`, …) and its own small PR into `v2`, reviewable in one sitting. Slices 1 and 2 can run at the same time.

| # | Slice | Done when |
|---|---|---|
| 0 | This plan | Agreed. |
| 1 | Accuracy audit | `docs/accuracy-audit.md` agreed: your list, the feed snapshot with verdicts, Bill 212 stretches, hand-written claims, MTO sources. Fixes tagged to slices. No code. |
| 2 | Scaffold | Vite + React + TS strict, lint (including the folder rules), Prettier, Vitest, Playwright, CI, an empty app shell that renders, a Worker stub served by `npm run dev`. No features. Bundle size budget set from the measured baseline. Folders appear as later slices fill them. |
| 3 | `shared/core.ts`, `types.ts`, `sources.ts` | All `core.js` checks from `check.mjs` pass as Vitest tests. Source and status rules tested. |
| 4 | `shared/bsky.ts` | The Bluesky reader checks pass; items carry their sources. |
| 5 | Worker | `permits.ts` with the new matching rules and `corridors.json`; `index.ts` ported; tests against real feed records pass; `/api/status` works in `npm run dev`. |
| 6 | Map boundary | `vector-map.js` moved, `.d.ts` written, `<MapView>` renders the basemap with demo markers and works; geocoding checks pass; basemap script reads `corridors.json`. |
| 7 | App shell | Header, tab bar, hash routing, demo banner, toast, share, site name and title from config. |
| 8 | Content pipeline | Vite plugin, content check, `content/works/` with today's `ACTIVE_WORKS` moved over and sourced, `CONTENT.md`. |
| 9 | Live data | `useLiveData` with source selection, polling, refresh on returning to the tab, demo data, merging hand-entered works with permits, geocoding of unmapped reports. |
| 10 | Reports list | Sheet and desktop sidebar, crew and works cards with sources and the new status words, unverified tags, summary line, sorting, card ↔ map interactions. |
| 11 | Report form | Dialog, pin map, use my location, live preview, 300-character check, post to Bluesky, copy, email tip. |
| 12 | Info tab | All sections from `content/info/` with sources and review dates, trusted sources list. |
| 13 | Build checks and tools | `check-build` (CSP, inline scripts, budgets), `SITE_URL` handling, basemap and image tools writing to `public/`. Docs: README, CONTRIBUTING, CLAUDE.md updated. |
| 14 | Final pass | Every checklist item covered in Playwright or checked by hand on real phones; every audit fix verified. |
| 15 | Cutover | See above. |

## Feature checklist

Written from the current code (`site/app.js`, `site/index.html`), not the README, which still describes camera features removed on Oct 14. **v2 matches today's features, not today's mistakes:** items marked *(changed)* follow the accuracy rules above.

**Shell and routing**

- [ ] Header with site name, icon and Share button (native share sheet, or copy link, or a prompt fallback)
- [ ] Phone: bottom tab bar. Desktop (≥900px): tabs in the header
- [ ] Hash routes: `#map`, `#info`, `#info/<section-id>` scrolls to that heading, `#map/<id>` focuses a report or works stretch
- [ ] Deep links wait for data to load before focusing
- [ ] Shared links strip `?demo`
- [ ] `?demo`: striped "SAMPLE DATA" banner linking to the live site; demo reports, works and trusted source
- [ ] Toast messages ("Link copied", "Couldn't reach Bluesky search", …)

**Data**

- [ ] Polls every `REFRESH_SECONDS` while visible; refreshes when the tab becomes visible again
- [ ] `/api/status` freshness rules (20 min Bluesky, 120 min permits) and browser fallback to Bluesky
- [ ] Livestream posts dropped
- [ ] Reports without coordinates geocoded: offline intersection first, then Nominatim (rate limited to one request per 1.1 s, Toronto bounding box), then the first street as approximate. Results cached in `localStorage` under `geo:v2`. At most 15 per pass
- [ ] Hand-entered works merge with a matching City permit (same street and cross streets, either order) *(changed: from `content/works/`, each source kept)*
- [ ] Hand-entered works disappear after `end`; permit works show as ended
- [ ] Permits matched by strong signals only; weak signals go to `review` *(changed)*
- [ ] "Couldn't load reports. Retrying soon." on failure

**Map**

- [ ] Layer order: works, then reports
- [ ] Report markers styled by status (verified, unverified dashed, cleared faded), with tooltip and popup
- [ ] Fit to reports and current works on load, unless the user has moved the map; phone padding keeps markers clear of the chips and sheet
- [ ] Works stripes by status, with tooltip and popup *(changed: the new status words, and the popup lists sources)*
- [ ] Bill 212 highlighting from `corridors.json` *(changed: one definition, checked against the law)*
- [ ] Locate button; map key; legend in the sheet

**Reports list**

- [ ] Summary line in all its variants *(changed: worded with the new statuses)*
- [ ] Order: current works, then reports (verified, upcoming, unverified, cleared; upcoming soonest first, others newest first), then ended works
- [ ] Crew card: status pill, title (`where`, or the post's first line trimmed to 70 chars), relative time, what, heading, date, approx / not mapped, up to 4 images, video thumbnails, up to 2 links, trusted-source notes, verified by / posted by, Map, Share and Post buttons
- [ ] Works card: pill, title, when, details, Map and Share buttons *(changed: lists every source with its date and link)*
- [ ] Empty state *(changed: no "Show N unverified" button)*
- [ ] Unverified reports always shown, with an "Unverified" tag *(changed: no Unverified toggle or `pref:pending`)*
- [ ] Reports expire after the report window *(changed: much shorter than 36 hours)*
- [ ] Phone: pull-up sheet, closes when focusing something on the map. Desktop: docked sidebar; hovering a card opens its map tooltip; clicking a card highlights it and flies the map there
- [ ] Clicking a map marker highlights its card and scrolls only the list
- [ ] "Want to help?" link to `#info/involved`

**Report form**

- [ ] Fields: what (4 options), where (required, 80 chars), heading (40), when (Toronto time, defaults to now), video link (120)
- [ ] Pin map opens at the main map's centre (zoom ≥14); tap to place; "Use my location" with Locating / unavailable messages
- [ ] Live preview of the post text, same format as today (tests pin it down exactly, since `core.ts` parses it back)
- [ ] Post on Bluesky opens the composer; blocks over 300 graphemes
- [ ] Copy button; Email tip button only when `TIPS_EMAIL` is set
- [ ] Dialogs close on ✕ and on backdrop click

**Info tab**

- [ ] Disclaimer; sticky left column on desktop with the emergency number, "say this" box and legal help
- [ ] Get involved (three groups and the Telegram warning), know your rights accordions, removals timeline with sources and organizations, how verification works (hashtag link, trusted sources with avatars), privacy, footer credit
- [ ] Every timeline entry has a source; each section shows when it was last reviewed *(changed)*
- [ ] All `tel:`, `mailto:` and external links as today (external links open in a new tab with `rel="noopener"`)

**Platform**

- [ ] Light and dark themes
- [ ] PWA manifest, icons, `theme-color`, link-preview tags
- [ ] Security headers and the CSP (no inline scripts)
- [ ] Works in iOS Safari: pinch, pan, tap targets, deep links

**Intended differences**

- Everything marked *(changed)* above, plus any fixes the audit adds.
- No `?v=N` query strings (Vite hashes filenames).
- One dev command instead of two.
- No traffic cameras: no camera layer, toggle, legend entry, dialog or `cameras.json`. Old `#cam/<id>` links open the map. The privacy text and the CSP drop the City camera image host (`opendata.toronto.ca`).

## Open questions

1. **Who reviews slice PRs** besides you, and is one approval enough to merge into `v2`?
2. **Open-source housekeeping:** add a code of conduct, issue and PR templates, and "good first issue" labels before going public? These could join slice 13.
