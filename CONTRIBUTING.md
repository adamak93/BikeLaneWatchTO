# Running, forking and contributing

Bike Lane Watch TO is a React + TypeScript site built with Vite, plus one small Cloudflare Worker. There are **no accounts, no API keys and no database**. If you can run Node, you can run it.

- **Changing the site's words?** You don't need any of this. See [CONTENT.md](CONTENT.md).
- **New to the code?** Read [docs/architecture.md](docs/architecture.md) after the quick start. It's the map of the code.

## Quick start

You need **Node 22.18 or newer**. Python 3 is optional, and only needed to rebuild the map from City data.

```bash
git clone <your fork's URL>
cd BikeLaneWatchTO
npm install
npm run dev
```

Then open:
- **http://localhost:8000/?demo**: sample reports, removal work and City work. A striped "SAMPLE DATA" bar marks it.
- **http://localhost:8000/**: the site as it is live. Crew reports are off (`SHOW_LIVE: false` in `src/config.ts`), so the map shows the lanes at risk and City work.

Edits show up in the browser as you save.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | The site on port 8000, reloading as you edit |
| `npm run dev:phone` | The same, reachable from a phone on your Wi-Fi (it prints the address) |
| `npm run dev:permits` | The same, plus `/api/status` built from the City's live permit feed by the Worker's own code, so removal work and City work show as on the live site |
| `npm run dev:worker` | Builds the site and runs it with the Cloudflare Worker on port 8787. See "The Worker" in the README |
| `npm test` | The tests, re-running as you edit (`npm test -- --run` runs them once) |
| `npm run check` | Everything CI runs: types, lint, formatting, tests and a production build. Run it before a pull request |
| `npm run build` | Builds the site into `dist/` |
| `npm run preview` | Builds and serves `dist/`, exactly as it's deployed |
| `npm run format` | Formats the code with Prettier |
| `npm run images` | Re-renders `og.jpg` and the app icons (needs Chrome or Chromium) |
| `npm run data:basemap` | Rebuilds `public/basemap/*.json` from Toronto Open Data (downloads about 97 MB to a temp folder) |

## Where things are

```
content/          the site's words, in Markdown (see CONTENT.md)
public/           served as-is: the basemap, photos (media/), icons, _headers
src/
  config.ts       ← settings: hashtag, trusted sources, live reports on/off, hand-entered works
  app/            the page frame: App.tsx (start here), routing, header, tabs
  features/       one folder per part of the page: involved/, map/, info/, report/
  data/           loading and shaping data (crew reports, removal work, City work, events)
  map/            the SVG map and the controller React uses to draw on it
  content/        reading content/*.md and showing it
  shared/         pure logic the Worker uses too (Bluesky reader, post parsing)
  worker/         the Cloudflare Worker: timers, KV, /api/status
  styles/         all the CSS (Tailwind, variables, globals) and theme.ts
tools/            build helpers, and the image and basemap builders
docs/             architecture.md: how it all fits together
wrangler.jsonc    Cloudflare settings: Worker name, timers, KV
```

## Common changes

| To… | Do this |
|---|---|
| Change some words | Edit the file in `content/`. [CONTENT.md](CONTENT.md) explains the format; `npm test` points to the file and line if something's off |
| Add a section of text | Write the `.md` file, add it to `PLACEMENTS` in `src/content/files.ts` with its layout, and put `<Content file="folder/file.md" />` where it goes (for example in `src/features/info/InfoTab.tsx`). The tests fail until all three are done |
| Add an event (ride, rally) | Copy `content/events/_template.md` to a new file and fill it in. It shows on the landing page, in the banner and on the map until it ends |
| Turn live crew reports back on | `SHOW_LIVE: true` in `src/config.ts` |
| Add a removal stretch by hand | Add it to `ACTIVE_WORKS` in `src/config.ts`. The tests check it can be found on the map |
| Change how a card looks | `src/pages/map/cards.tsx` for the markup, Tailwind classes there, or `src/styles/map.css` |
| Change what's drawn on the map | `src/map/controller.ts` (and `src/map/popups.ts` for the popups) |
| Change what counts as removal work | `REMOVAL` in `src/worker/permits.ts`, with a test in `permits.test.ts` using the real permit's wording |
| Add a tab | A component in `src/features/`, placed in `App.tsx`; add it to `TAB_PATHS` and `isPagePath` in `src/lib/paths.ts`, to `TABS` in `src/app/TabBar.tsx` and `TITLES` in `App.tsx`, and a `no-cache` rule for its path in `public/_headers` |
| Use a new outside service | Add its address to `tools/security-policy.ts`, or browsers will block it on the live site (the dev server doesn't enforce the policy) |

## Testing

**Automated:** `npm test`. [docs/architecture.md](docs/architecture.md#tests) lists what each test file covers. Every one of the old `tools/check.mjs` checks is still there, and more. When you fix a bug, add a test that would have caught it, next to the code (`works.ts` → `works.test.ts`).

**In a browser:**
- `?demo` covers every state (verified, upcoming, unverified, cleared; removal underway, scheduled and permit ended; City work) without touching Bluesky or the Worker.
- Resize across 900px to check both the phone and desktop layouts. Dev tools' device mode is fine for layout, but not for touch.

**On a phone:**
- **Same Wi-Fi:** run `npm run dev:phone` and open the printed address. Location, share and copy need HTTPS on phones, so they won't work over this plain-HTTP address. Everything else does.
- **Real HTTPS:** a tunnel such as `cloudflared tunnel --url http://localhost:8000` gives you a temporary `https://` address where those work too.
- **iOS Simulator** (Xcode): Safari in the simulator reaches `http://localhost:8000` directly.
- **Android Emulator** (Android Studio): use `http://10.0.2.2:8000`.

**The real Bluesky flow, without going public:** in `src/config.ts`, set `HASHTAG` to something unique (for example `BLWtest` plus your initials), `TRUSTED_SOURCES` to your own handle, and `SHOW_LIVE` to `true`. Post from the site's **Report a crew** form, then repost as yourself to see it turn verified. Posts on Bluesky are public, so delete your test posts afterwards, and don't commit the test settings.

## Code conventions

- **One job per file.** If a file starts doing two things, split it. Put pure logic (no React, no DOM) in its own `.ts` file so it's easy to test.
- **Code the Worker uses goes in `src/shared/`,** and must not touch the DOM or React. Lint enforces this.
- **Words go in `content/`,** not in code. Labels on buttons and forms are the exception.
- **Outside text is never HTML.** Let React escape it. Map popups go through `esc()`, and links from outside through `safeUrl()`.
- **Comments say why,** and each file starts with a short note on its job. Write for someone who has never seen the project.
- **Phones first.** Write base styles for phones, then adjust in the `min-width: 900px` block at the end of the same CSS file.
- **Keep it light.** The tests enforce size budgets for the map data.
- **Never** store visitor data, add analytics or require an account.
- Prettier formats the code (`npm run format`); don't hand-format around it.

## Pull request checklist
- [ ] `npm run check` passes
- [ ] Tried it at phone width and desktop width (and with `?demo`)
- [ ] New outside services are added to `tools/security-policy.ts`
- [ ] No test hashtag, test trusted sources or personal info in `src/config.ts`

## Forking for your own group or city

**Use your own name, hashtag and trusted sources.** People make safety decisions based on what the site marks as verified, so a fork must never be mistaken for the original. The MIT license covers the code, not the name.

1. **Settings:** in `src/config.ts`, set `SITE_NAME`, `HASHTAG` (pick one nobody else uses), `TRUSTED_SOURCES`, `SITE_URL`, and optionally `TIPS_EMAIL`. Change `name` in `wrangler.jsonc` too.
2. **Text:** in `content/`, update the rights, legal help, removal timeline and Get involved links. Phone numbers and laws are Ontario-specific.
3. **Images:** run `npm run images` so the preview card shows your name.
4. **Deploy:** connect your fork to Cloudflare Workers (deploy command `npx wrangler deploy`). For the site alone without the Worker, run `npm run build` and upload `dist/` to any static host, or opt in to `.github/workflows/deploy-pages.yml`; see the comments at its top.

**Another city:** the map and the geocoder use Toronto's Open Data. You'd need to point `tools/build-basemap.py` at your city's street centreline and cycling network (or OpenStreetMap), and change the projection centre in it and in `src/map/basemap.ts` and `src/map/vector-map.ts`. The permit scan in `src/worker/permits.ts` is Toronto-specific too. The rest of the site is city-agnostic.

## License, data and attribution
Code and text are [MIT](LICENSE). By contributing, you agree your contribution is released under the same license.

The street map and bike network are from the City of Toronto, under the [Open Government Licence – Toronto](https://open.toronto.ca/open-data-license/). Keep the "Map data © City of Toronto" credit and the attribution in the Info tab. See [NOTICE.md](NOTICE.md). Reports are public Bluesky posts, displayed with links back to their authors.
