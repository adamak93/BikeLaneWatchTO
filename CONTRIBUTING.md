# Contributing

Bike Lane Watch TO is a Vite + React + TypeScript app with a small Cloudflare Worker. If you know React, you can find your way around in an afternoon.

## Quick start

You need **Node 22.18+**. Python 3 is only needed to rebuild the basemap.

```bash
git clone <your fork's URL>
cd BikeLaneWatchTO
npm install
npm run dev
```

Then open **http://localhost:5173/?demo** for sample data covering every status (marked with a striped "SAMPLE DATA" bar), or **http://localhost:5173/** for live data from Bluesky.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | The app and the Worker together, with hot reloading |
| `npm test` | Unit and component tests (Vitest), in watch mode |
| `npm run test:e2e` | End-to-end tests (Playwright) at phone and desktop sizes, against the production build in the real Workers runtime. First time: `npx playwright install chromium` |
| `npm run check` | Everything CI runs: typecheck, lint, formatting, tests, build, build checks |
| `npm run build` | Production build into `dist/` |
| `npm run format` | Format everything with Prettier |
| `npm run cf-typegen` | Regenerate the Worker's types after editing `wrangler.jsonc` |
| `npm run data:basemap` | Rebuild `public/map/*.json` from City of Toronto data (Python 3, ~97 MB download) |

To run one test file: `npx vitest run src/shared/sources.test.ts`. To run one test by name: `npx vitest run -t "never calls a permit"`.

**Trying the Worker's timers locally:** with `npm run dev` running, open `http://localhost:5173/cdn-cgi/handler/scheduled?cron=*/3+*+*+*+*` (Bluesky) or `?cron=*/15+*+*+*+*` (City permits), then `/api/status`.

## How the code is organized

```text
src/
  shared/     logic used by both the app and the Worker. No DOM, no React.
              types.ts (the data shapes), sources.ts (status rules), core.ts (post parsing,
              Toronto time), bsky.ts (Bluesky reader), corridors.json (the Bill 212 lanes)
  worker/     the Cloudflare Worker: timers, KV, /api/status, City permit scanning
  app/        the shell: layout, tabs, routing, shared state (appContext.ts), live data, demo data
  features/
    map/          <MapView>, the pin picker, geocoding, and the map renderer (vector-map.js)
    reports/      the list of works and reports, its cards and logic
    report-form/  the "Report a crew" dialog
    info/         the Rights & info tab
  lib/        small browser helpers (sharing, storage)
content/      the info tab's text and hand-entered works, in Markdown (see CONTENT.md)
public/       files served as-is: the basemap, icons, manifest, _headers
scripts/      build-time code: the content pipeline, security policy, build checks
tools/        the basemap builder
e2e/          Playwright tests
```

Each feature folder holds its components, styles and tests together.

**Data flow:** the Worker's timers save Bluesky reports and City permits to KV, and `/api/status` serves them. In the app, `useLiveData` (in `app/data/`) polls that, falls back to reading Bluesky in the browser, merges in the hand-entered works from `content/works/`, and places them on the map. `AppProvider` works out each item's status with the rules in `shared/sources.ts`, and features read everything through `useApp()`.

## Rules

These keep the project easy to work on. Lint enforces the ones marked ⚙.

1. **Components render; hooks fetch and hold state; logic lives in plain functions with tests.** A component never calls `fetch` itself.
2. **Nothing reaches the map or a card without a source.** The types require one; don't work around them. Status words come from `shared/sources.ts`, and must never claim more than the source does.
3. ⚙ **Nothing from outside is rendered as HTML.** No `dangerouslySetInnerHTML`. Outside links go through `safeUrl()`. The map popups are the one place that builds HTML strings: use `esc()` there.
4. ⚙ **`shared/` can't import from the app, use React, or touch `window` or `document`**, because the Worker imports it. ⚙ The app can't import Worker code: share it through `shared/`.
5. **Only `features/map/` touches the map renderer.** The rest of the app talks to `<MapView>` through its props. A rework of the map is planned; this keeps it contained.
6. **Phones first.** Base styles target phones; desktop changes go in `@media (min-width: 900px)`. Styles live in a CSS Module next to their component; `app/global.css` holds only design tokens, base styles and the map renderer's styles.
7. **Logic with branches gets a test next to it** (`thing.ts` → `thing.test.ts`). Fixing a parsing, geocoding or permit-matching bug? Add the case that broke.
8. **Keep it light.** The build fails if the JavaScript goes over 110 KB gzipped or the basemap over its budget.
9. **Adding an outside service?** Add its host to `scripts/security-policy.ts`. The build check fails if the code calls a host the policy doesn't allow.
10. **Never store visitor data, add analytics or require an account.**

## Testing

| What | Where | Tool |
|---|---|---|
| Shared logic, the Worker, permit matching (against real City records), the content rules | next to the code, and `scripts/content/` | Vitest (Node) |
| Components and the whole app in demo mode | next to the components | Vitest + Testing Library (jsdom) |
| The feature checklist in a real browser, on the production build | `e2e/` | Playwright, phone (390×844) and desktop (1280×800) |
| Size budgets, security policy, no inline scripts | `scripts/check-build.ts` | runs after `npm run build` |

**On a phone:** run `npm run dev -- --host` and open the printed address on the same Wi-Fi. Location and sharing need HTTPS on phones; a tunnel such as `cloudflared tunnel --url http://localhost:5173` gives you one.

**The real Bluesky flow, without going public:** in your local `src/shared/config.ts`, set `HASHTAG` to something unique and `TRUSTED_SOURCES` to your own handle. Post from the site's report form, then repost as yourself to see it confirmed. Delete your test posts afterwards, and don't commit the test settings.

## Forking for your own group or city

**Use your own name, hashtag and trusted sources.** People make safety decisions based on what the site marks as confirmed, so a fork must never be mistaken for the original. The MIT license covers the code, not the name.

1. **Settings:** in `src/shared/config.ts`, set `SITE_NAME`, `HASHTAG`, `TRUSTED_SOURCES`, `SITE_URL` and optionally `TIPS_EMAIL`.
2. **Text:** edit `content/info/`. Phone numbers and laws are Ontario-specific.
3. **Another city:** point `tools/build-basemap.py` at your city's street centreline and cycling network, change the projection centre in it and in `features/map/vector-map.js`, and rewrite `src/shared/corridors.json` and the permit scanner for your city's data.

## Pull request checklist

- [ ] `npm run check` and `npm run test:e2e` pass
- [ ] Tried it at phone width and desktop width (and with `?demo`)
- [ ] Anything new on the map or in a card shows its source
- [ ] No test hashtag, test trusted sources or personal info in `config.ts`

## License, data and attribution

Code and text are [MIT](LICENSE). By contributing, you agree your contribution is released under the same license.

The street map, bike network and permits are from the City of Toronto, under the [Open Government Licence – Toronto](https://open.toronto.ca/open-data-license/). Keep the "Map data © City of Toronto" credit. See [NOTICE.md](NOTICE.md). Reports are public Bluesky posts, displayed with links back to their authors.
