# Running, forking and contributing

Bike Lane Watch TO is a React + TypeScript app, built with Vite. There are **no accounts, no API keys and no database.** A small Cloudflare Worker keeps the live data fresh, but the site runs without it.

## Quick start

You need **Node 22.12+**. Python 3 is optional, and only needed for refreshing City data.

```bash
git clone <your fork's URL>
cd BikeLaneWatchTO
npm install
npm run dev
```

Then open:
- **http://localhost:5173/?demo**: sample reports, City work and the active works stripe. A striped "SAMPLE DATA" bar marks it.
- **http://localhost:5173/**: live data from Bluesky. With no `TRUSTED_SOURCES` set, everything shows as unverified, so tap **Unverified** to see it.

`npm run dev` updates the page as you save, usually without a reload.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | The dev server on port 5173 (`-- --port 3000` to change it) |
| `npm run dev:phone` | Same, but reachable from a phone on your Wi-Fi (prints the address) |
| `npm run dev:permits` | Same, plus `/api/status` built from the City's live permit feed by the Worker's own code, so removal work and City work show as on the live site |
| `npm run dev:worker` | Builds the site, then runs it with the Cloudflare Worker on port 8787 (downloads Wrangler on first run). See "The Worker" in the README |
| `npm run check` | All automated checks (`tests/`) |
| `npm run check:build` | Builds, then runs every check, including the ones on the build output (runs on GitHub for every push and pull request) |
| `npm run check:watch` | The checks, re-run as you save |
| `npm run lint` | ESLint (also runs on GitHub) |
| `npm run build` | Type-checks, then builds the site into `dist/` |
| `npm run preview` | Serves `dist/` locally, as it will be deployed |
| `npm run images` | Re-renders `og.jpg` and the app icons from the real map (needs Chrome or Chromium) |
| `npm run data:cameras` | Refreshes `public/cameras.json` from Toronto Open Data |
| `npm run data:basemap` | Rebuilds `public/basemap/*.json` from Toronto Open Data (downloads about 97 MB to a temp folder) |

You don't need to build before deploying: Cloudflare runs `npm run build` itself on every push to `main` (set in `wrangler.jsonc`).

## How it fits together

```
index.html                page shell: head, link-preview tags, <div id="root">
src/
  main.tsx                starts React and the router, loads the styles
  App.tsx                 the pages: /, /map, /map/<id>, /info, /cam/<id>
  pages/                  InvolvedPage, InfoPage: which content file goes where (<Content file="…" />)
  components/
    layout/               AppLayout (keeps the map mounted on every tab), header, tab bar, event and demo banners
    map/                  MapView, the list, legend, report form, camera viewer; layers/ draws each overlay
    cards/                report, works, City work and event cards
    content/              renders a content file: <Content>, one component per block
    ui/                   buttons, chips, pills, dialog, toast
  content/                ← all the words, in Markdown (see CONTENT.md)
    involved/*.md           Get involved tab (the landing page)
    info/*.md               Rights & info tab
    map/*.md                the map's note, and the "check first" box in the report form
    events/*.md             one file per event
  constants/config.ts     ← settings: hashtag, trusted sources, live reports on/off, active works, map centre
  constants/              also map settings (map.ts), tab paths (tabs.ts), outside links (urls.ts), ?demo (mode.ts)
  hooks/                  live data, cameras, events, City work, polling, the phone sheet's drag
  services/               /api/status, cameras, events, geocoding, removal works, ?demo sample data
  lib/vector-map/         the self-hosted SVG map: basemap, camera, gestures, labels, overlays, offline intersections
  lib/bluesky/            Bluesky reader + post parsing + verification (also used by the Worker: no browser-only code)
  lib/markdown/           the content parser and each layout's rules (pure; the checks use them too)
  utils/                  small helpers: paths, time, links, sharing, storage
  types/                  shared TypeScript types
  styles/                 base (colour tokens, light + dark), layout, content, map, dialogs
public/                   copied into dist/ as-is: basemap, cameras.json, media/, icons, og.jpg, _headers
tests/                    the checks (Vitest)
worker/                   Cloudflare Worker: timers that refresh Bluesky + City permits, /api/status
tools/                    image and data builders, and the dev server's permits plugin
wrangler.jsonc            Worker settings (name, build command, site folder, timers, KV)
vite.config.ts            build settings and the Content-Security-Policy
```

### Common changes

| To… | Do this |
|---|---|
| Change some words | Edit the file in `src/content/`. [CONTENT.md](CONTENT.md) explains the format; `npm run check` points to the file and line if something's off |
| Add a link (volunteer, legal help…) | Add a line to the list in that section's `.md` file: `- **Name**: what it is [Label](https://…)` |
| Add a section | Write a new `.md` file named `NN-name.layout.md` (its place on the page, a name, its layout) with a matching `layout:` setting in the folder of its page (`src/content/involved/`, `info/` or `map/`), then add `<Content file="folder/file.md" />` where it goes on that page in `src/pages/` (or the map components). The check fails if a file isn't placed, is placed on another folder's page, its number is out of page order, its name's layout doesn't match its setting, or a `<Content>` has no file |
| Change how sections look | Text styles are in `src/styles/content.css`. Each content file picks its layout with `layout:` in its settings (`section`, `timeline`, `accordion`, `boxed`, `hero`, `emergency`, `photo`, `event`), and its folder is its page; the layouts are listed in `src/lib/markdown/layouts.ts`, their rules in `checks.ts` and their markup in `src/components/content/` |
| Add an event (ride, rally) | Copy `src/content/events/_template.event.md` to a new file and fill it in (see "Events" in CONTENT.md). It shows on the landing page, the banner and the map until it ends |
| Turn live crew reports back on | `SHOW_LIVE: true` in `src/constants/config.ts` |
| Add a tab | Add it to `Tab` in `src/types/tab.ts`, `TAB_PATHS` in `src/constants/tabs.ts`, `isPagePath` in `src/utils/paths.ts`, a `<Route>` in `src/App.tsx`, `TITLES` in `src/components/layout/AppLayout.tsx` and `TABS` in `TabBar.tsx`, and a `no-cache` rule for its path in `public/_headers` |
| Change the map | `src/pages/MapPage.tsx` is the tab; in `src/components/map/`, `MapView.tsx` sets the map up, `layers/` draws on it, `MapList.tsx` fills the side list. The map itself is `src/lib/vector-map/` |
| Use a new outside service | Add it to the CSP in `vite.config.ts` (and to `NEEDED` in `tests/build.test.ts`). The build check fails until you do |

**Data flow:** every few minutes the Worker searches Bluesky for posts with the hashtag, reads each trusted source's feed, and reads the City's road-restriction permits. It saves the result in Cloudflare KV, and the page reads it from `/api/status`. If that's unavailable (for example with `npm run dev`), the browser reads Bluesky itself, with the same code. A repost by a trusted source marks a post verified (see the README). The map, cameras and bike network come from City of Toronto Open Data, bundled with the site. There's no database and no accounts.

## Testing

**Automated:** `npm run check` runs the checks in `tests/` against the app's real code (Vitest). They cover:
- turning Bluesky-shaped posts into reports and streams, including the composer's shortened links (`bluesky.test.ts`)
- Toronto time across daylight saving, link sanitising, exact hashtag matching
- the Bluesky reader: a trusted-source repost comes back verified; `#cleared` and `#notverified` quote-posts
- City permits: picking out removal work, ignoring marathons and utility work, scheduled → underway → ended, and that the scan stays fast on a 4 MB feed (`permits.test.ts`)
- offline intersection lookup against known coordinates, and placing every `ACTIVE_WORKS` entry (`map.test.ts`)
- every content file follows the rules in CONTENT.md (including its `layout:`, matching its name), is placed on its folder's page in the order its number says, its links between sections go somewhere, its photos exist, and every event pin can be placed (`content.test.ts`)
- the settings in `config.ts` (`config.test.ts`)
- the code the Worker imports from `src/` has nothing browser-only (`worker-shared.test.ts`)
- on a fresh build (`npm run check:build`): file-size budgets, no inline scripts, and that the security policy allows every outside service the code uses (`build.test.ts`)

Warnings that don't fail the check (an event that has ended, an empty `TIPS_EMAIL`) print as `! …`. Add a case when you fix a parsing or geocoding bug. `npm run build` also type-checks `tests/`.

**In a browser:**
- `?demo` covers every state (verified, upcoming, unverified, cleared; removal underway, scheduled and permit ended; City work) without touching Bluesky or the Worker.
- Resize across 900px to check both the phone and desktop layouts. Browser dev tools' device mode is fine for layout, but not for touch.
- `npm run build && npm run preview` shows the production build, with the Content-Security-Policy on (the dev server leaves it off).

**On a phone:**
- **Same Wi-Fi:** run `npm run dev:phone` and open the printed address. Location, share and copy need HTTPS on phones, so they won't work over this plain-HTTP address. Everything else does.
- **Real HTTPS:** a tunnel such as `cloudflared tunnel --url http://localhost:5173` gives you a temporary `https://` URL where those work too.
- **iOS Simulator** (Xcode): Safari in the simulator reaches `http://localhost:5173` directly. This is how pinch, pan and tap targets were tested.
- **Android Emulator** (Android Studio): use `http://10.0.2.2:5173` (start the server with `npm run dev:phone`).

**The real Bluesky flow, without going public:** in your local `src/constants/config.ts`, set `HASHTAG` to something unique (for example `BLWtest` plus your initials) and `TRUSTED_SOURCES` to your own handle. Post from the site's **Report a crew** form, then repost as yourself to see it turn verified. Posts on Bluesky are public, so delete your test posts afterwards, and don't commit the test settings.

## Forking for your own group or city

**Use your own name, hashtag and trusted sources.** People make safety decisions based on what the site marks as verified, so a fork must never be mistaken for the original. The MIT license covers the code, not the name.

1. **Settings:** in `src/constants/config.ts`, set `SITE_NAME`, `HASHTAG` (pick one nobody else uses), `TRUSTED_SOURCES`, `EVENTS_ACCOUNT` (your Bluesky account's DID, or `''`), `SITE_URL`, and optionally `TIPS_EMAIL`. Change the name and description in `index.html` and `public/manifest.webmanifest` too.
2. **Text:** in `src/content/`, update the rights, legal help, removal timeline and Get involved links. Phone numbers and laws are Ontario-specific.
3. **Images:** run `npm run images` so the preview card shows your name.
4. **Deploy:** on Cloudflare, change `name` in `wrangler.jsonc` and connect your fork (Workers Builds, deploy command `npx wrangler deploy`). Anywhere else, run `npm run build` and upload `dist/` (see "Build and deploy" in the README).

**Another city:** the map, geocoder and cameras use Toronto's Open Data. You'd need to point `tools/build-basemap.py` at your city's street centreline and cycling network (or OpenStreetMap), change the projection centre in it (the app reads it from the basemap files), change `MAP_CENTER` in `config.ts` and `TORONTO_BOX` in `src/lib/bluesky/fields.ts`, and replace the camera source. The rest of the site is city-agnostic.

## Code conventions

- **TypeScript, React function components and hooks.** Keep dependencies few: every one ships to phones on mobile data. Ask before adding one.
- **One job per file.** If a file starts doing two things, split it. Components draw; data fetching and logic go in `hooks/`, `services/`, `lib/` and `utils/`.
- **Code the Worker uses must not touch the browser.** `src/constants/config.ts`, `src/lib/bluesky/` and what they import run on Cloudflare too: no `window`, `document`, `location` or `localStorage`. `npm run check` fails if they do.
- **Words go in `src/content/`, not in code.** UI labels on buttons and forms are the exception.
- **Never trust outside text.** React escapes text for you; don't use `dangerouslySetInnerHTML`. Map popups are HTML strings, so anything from outside goes through `esc()` (`src/utils/html.ts`) first. Links from posts and permits go through `safeUrl()` (`src/utils/url.ts`).
- **No inline scripts.** The Content-Security-Policy blocks them, and the build check fails on them. New outside services go in the policy in `vite.config.ts`, and the check tells you if you forget.
- **Phones first.** Write base styles for phones, then adjust in the `min-width: 900px` block at the end of the same CSS file.
- **Keep it light.** The build check enforces size budgets for the map data.
- **Never** store visitor data, add analytics or require an account.

## Pull request checklist
- [ ] `npm run lint` and `npm run check:build` pass
- [ ] Tried it at phone width and desktop width (and with `?demo`)
- [ ] New outside services are added to the CSP in `vite.config.ts`
- [ ] No test hashtag, test trusted sources or personal info in `config.ts`

## License, data and attribution
Code and text are [MIT](LICENSE). By contributing, you agree your contribution is released under the same license.

The street map, bike network and traffic cameras are from the City of Toronto, under the [Open Government Licence – Toronto](https://open.toronto.ca/open-data-license/). Keep the "Map data © City of Toronto" credit and the attribution in the Info tab. Camera images aren't in the repo; browsers load them live from the City. See [NOTICE.md](NOTICE.md). Reports are public Bluesky posts, displayed with links back to their authors.
