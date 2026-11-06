# How the code fits together

This is the map of the code for developers. To run it, see [CONTRIBUTING.md](../CONTRIBUTING.md). To change the site's words, see [CONTENT.md](../CONTENT.md): they're Markdown files, and no code is needed.

## The big picture

```
                       ┌────────────────────────── Cloudflare ──────────────────────────┐
  Bluesky API ───┐     │  Worker (src/worker/)                                          │
                 ├────▶│   every 3 min:  read Bluesky        ──┐                         │
  City permits ──┘     │   every 15 min: read City permits   ──┴──▶ KV ──▶ GET /api/status │
  (4 MB feed)          │                                                                 │
                       │  Static files (dist/, built by Vite) ── index.html, JS, CSS, map │
                       └─────────────────────────────────────────────────────────────────┘
                                         │                    │
                                         ▼                    ▼
                                 Browser: React app (src/) reads /api/status every 2 min
                                 (10 with live reports off). If it's missing or stale,
                                 it reads Bluesky itself.
```

There's no database and no accounts. The Worker is the only server code, and all it does is save what it read for the site to fetch.

## Folders

Each folder has one job. The arrows show which folders may import which: lint enforces the rules for `shared/` and `worker/` (see `eslint.config.js`).

```
src/
  main.tsx        starts React
  config.ts       site settings: hashtag, trusted sources, live reports on/off, hand-entered works
  shared/         pure logic for the browser AND the Worker: no DOM, no React
    types.ts        the shapes of reports, permits and /api/status. Start here.
    core.ts         Bluesky post → crew report; Toronto time; link safety
    bsky.ts         reads Bluesky and works out what's verified
  worker/         the Cloudflare Worker: timers, KV, /api/status
    index.ts        the entry point (only a default export is allowed)
    jobs.ts         the two timer jobs, saving and error reporting
    permits.ts      City road restrictions → removal work and City work
  content/        the words: content/*.md (repo root) → parsed → React elements
    parse.ts        the Markdown subset (pure)
    files.ts        bundles every .md file; PLACEMENTS says which layout each one gets
    events.ts       event settings (dates, place, pin)
    check.ts        extra rules per layout, run by the tests
    render/         <Content file="…"> and the layouts (hero, emergency, event…)
  data/           loads and shapes data for the page
    use*.ts         React hooks: live data, works on the map, events, geocoding
    reports.ts      report status, sorting and the summary line (pure)
    works.ts        removal work: merging permits with hand-entered works (pure)
    cityWork.ts     other City work (pure)
    status.ts       fetching /api/status
    demo.ts         sample data for ?demo
  map/            the map, framework-free
    vector-map.ts   the SVG renderer: drawing, gestures, labels, popups
    basemap.ts      loading the street data and the [lat, lng] ↔ map projection
    intersections.ts offline intersection lookup (findIntersection, streetBetween)
    overlays.ts     markers and lines
    geometry.ts, svg.ts  small helpers
    controller.ts   what React calls to draw reports, works, City work and events
    popups.ts       the HTML inside map popups (escaped)
    geocode.ts      "Bloor & Spadina" → coordinates
  app/            the page frame
    App.tsx         owns the shared state and lays out the page
    AppContext.ts   what every component can read and do: useApp()
    useRouter.ts    paths (/, /map/<id>, /info#section) without page reloads
    Header, TabBar, EventBanner, DemoBanner
  features/       one folder per part of the page
    involved/       Get involved (the landing page) and the events block
    map/            the map tab: MapView, the list (Sheet), cards, key and legend
    info/           Rights & info, trusted sources
    report/         "Report a crew": the form, the pin picker, building the post
  lib/            small browser helpers: paths, storage, sharing, media queries
  styles/         all styles: index.css (Tailwind), variables.css (tokens), globals.css, the v1 files per area, theme.ts
  test/           test helpers and fixtures
tools/            build helpers (Vite plugins, security policy), image and basemap builders
public/           served as-is: the basemap, photos, icons, _headers
content/          the site's words (see CONTENT.md)
```

## How data flows

1. **`App.tsx`** calls the data hooks:
   - `useLiveData` polls `/api/status`. It returns crew reports, trusted sources, removal permits and City work. With live reports off (`SHOW_LIVE: false`), it returns City work only. With `?demo` it returns sample data and fetches nothing.
   - `useWorks` merges permits with `CONFIG.ACTIVE_WORKS` and finds each stretch on the street network.
   - `useEvents` returns the events in `content/events/` that haven't ended, with their map pins. It re-renders when the next one ends.
   - `useGeocoded` finds places for reports that gave a "Where:" but no GPS.
2. App puts all of that, plus the shared UI state (selected card, sheet open, the "Unverified" choice), into **`AppContext`**.
3. Components read it with **`useApp()`** and call its functions: `select(id)`, `showOnMap(id)`, `openReport()`, `notify(msg)`.

State lives in one place, and changes go one way. To find where something comes from, start at `AppValue` in `src/app/AppContext.ts`.

## The map

The map is a hand-written SVG renderer (`src/map/vector-map.ts`), not a library, and it isn't a React component. It draws about 250 KB of City street data with no tiles and no third-party servers, and nobody outside sees what visitors look at. React drives it through **`MapController`** (`src/map/controller.ts`):

- `MapView.tsx` creates one controller for its element, and redraws a layer in an effect whenever that layer's data changes (`drawReports`, `drawWorks`, `drawCityWork`, `drawEvents`).
- The controller remembers which overlay belongs to which id, so `focus(id)` (from a card's 📍 Map button or a `/map/<id>` link) and `showTooltip(id)` (hovering a card on desktop) work by id.
- Popups are HTML strings, because they're drawn outside React. `src/map/popups.ts` builds them, escapes every outside value, and is tested for it.

Offline intersection lookup (`findIntersection`, `streetBetween`) is in `intersections.ts`, on top of the data in `basemap.ts`. Neither needs the DOM, so the tests run it against the real basemap files.

## Content

The words are Markdown files in `content/`, written by volunteers. Vite bundles them at build time (`import.meta.glob` in `src/content/files.ts`), and `parse.ts` turns each one into a small tree. `render/` turns the tree into React elements, so content can never inject HTML. Only https, tel, mailto and in-site links are allowed.

`PLACEMENTS` in `files.ts` lists every file and its layout. `<Content file="info/rights.md" />` shows one, and TypeScript rejects a name that isn't listed. The tests check that:
- every file follows the rules,
- every file is placed on the page,
- links between sections go somewhere,
- every event's map pin can be found.

## Pages and links

There are three tabs, and each has a real path: `/`, `/map` and `/info`. `/map/<id>` points to one report, stretch or event, and `/info#legal-help` to a section. The server answers every path with `index.html`, and `useRouter` decides what to show. One document-wide click listener turns clicks on in-site links into `history.pushState`, which covers links in content files and map popups too. Old links still work: `#info/removals`, `#map/<id>`, and `/cam/<id>` from when the site had traffic cameras.

All three tabs stay mounted and hidden tabs get the `hidden` attribute, so the map keeps its view and sections can be scrolled to.

## Styling

Styles use [Tailwind CSS](https://tailwindcss.com) v4, built by `@tailwindcss/vite`. Every style lives in `src/styles/`. `index.css` is the one stylesheet, imported in `main.tsx`. It loads Tailwind, `variables.css` (the design tokens), `globals.css` (bare elements and helpers like `.muted`) and the v1 stylesheets (`layout.css`, `content.css`, `map.css`, `dialogs.css`), which keep their class names and look. `theme.ts` is the TypeScript side: the `WIDE` breakpoint, `cssVar()` to read a token, and the map's fixed colours.

- **New styles:** use utility classes in the markup. The site's colours are Tailwind names: `bg-card`, `text-ink-2`, `border-line`, `bg-crew-soft`, `rounded-card`, `shadow-card`. They read the CSS variables in `variables.css`, so dark mode works without `dark:` classes. Write phone styles first and add `wide:` (900px and up) for desktop.
- **Utilities beat the v1 CSS.** The v1 files are in a lower cascade layer, so a utility on an element always wins.
- **No Preflight.** Tailwind's reset is left out because the v1 CSS styles bare elements itself.
- Colours are CSS variables in `variables.css`, with dark mode values. The map reads them through `cssVar()` in `theme.ts`, so markers follow the theme. To add a colour, put it in `variables.css` (light and dark) and map it to a Tailwind name in `index.css`.

## Tests

`npm test` runs Vitest. Tests sit next to the code they test (`works.ts` → `works.test.ts`).

| What | Where | Runs in |
|---|---|---|
| Post parsing, Toronto time, link safety | `src/shared/core.test.ts` | Node |
| Verification rules against a fake Bluesky | `src/shared/bsky.test.ts` | Node |
| City permits: what counts as removal, lifecycle, speed on a 4 MB feed | `src/worker/permits.test.ts` | Node |
| KV write limits and error reporting | `src/worker/jobs.test.ts` | Node |
| Offline intersections and `ACTIVE_WORKS` against the real basemap | `src/map/intersections.test.ts` | Node |
| Every content file against CONTENT.md's rules | `src/content/content.test.ts` | Node |
| The Markdown subset | `src/content/parse.test.ts` | Node |
| Report status, sorting, works merging, popups escaping, the report post | `src/data/*.test.ts`, `src/map/popups.test.ts`, `src/features/report/*.test.ts` | Node |
| Settings and the security policy | `src/config.test.ts`, `src/test/security-policy.test.ts` | Node |
| The whole page: tabs, links, old links, demo data, the report form, events | `src/app/App.test.tsx` | jsdom (a simulated browser) |

Component tests start with `// @vitest-environment jsdom`. In them, `fetch` serves files from `public/` and returns 404 for everything else, so tests never touch the network.

## Security

- **Content-Security-Policy:** `tools/security-policy.ts`, added to `index.html` by the build. Scripts load only from the site itself. Adding an outside service? Add it there. `src/test/security-policy.test.ts` fails if the code calls a host the policy doesn't allow.
- **No raw HTML from outside.** React escapes text. `dangerouslySetInnerHTML` is banned by lint. Map popups escape everything with `esc()`. Links from Bluesky go through `safeUrl()`.
- **Nothing about visitors is stored** except their own preferences, in their own browser (`src/lib/storage.ts`).

## Decisions, and why

| Decision | Why |
|---|---|
| React + TypeScript, strict | Contributors know React. Types make the data's shape explicit where bugs live: Bluesky posts, `/api/status`, City permits. |
| No router or state library | Three tabs and one polled endpoint. `useRouter` and one context cover it, and there's less to learn. |
| Tailwind, with the v1 CSS kept underneath | New styles are utilities next to the markup, and the design stays exactly as in v1 until each part is moved over. |
| The map stays framework-free | It already works on phones (pinch, coast, tap targets), and drawing thousands of street paths through React would be slower. The controller keeps the boundary in one place. |
| Content bundled at build time | No fetch per section, and the tests check the same files that ship. A content edit still deploys by itself on a push to main. |
| One Worker, unchanged in shape | Same name, timers, KV and `/api/status` format as v1, so the switch to v3 changes how the site is built, not how it runs. |
