# Bike Lane Watch TO

> **This is the v2 branch:** a rewrite in React and TypeScript, focused on accurate, sourced information about the Bill 212 bike lane removals. It has every v1 feature except traffic cameras, which are back-burnered. The live site still runs v1 from `main` until cutover. See [the rewrite plan](docs/rewrite-plan.md) and [the accuracy audit](docs/accuracy-audit.md).

An account-free, phone-first site that shows where bike lane removal work is happening in Toronto, and what people at the sites should know about their rights.

- **Map:** the bike lanes covered by Bill 212 (Bloor St, Yonge St, University Ave, and since June 2025 Avenue Rd and Queen's Park Cres), stretches of removal work, and crew reports.
- **Rights & info:** the legal support number, know-your-rights, legal contacts, a sourced timeline, and how the information is gathered.

There are no accounts, no analytics and no database.

## Where the information comes from

Every report and stretch of work on the map says where it came from and when it was last checked. Nothing claims more than its source does.

| Source | How it gets on the site | Shown as |
|---|---|---|
| **City of Toronto permits** | Automatically, every 15 minutes, from the City's [road restrictions](https://open.toronto.ca/dataset/road-restrictions/) feed | "City permit active", never "confirmed" |
| **Ministry of Transportation** | Entered by hand from MTO notices, in [`content/works/`](content/works/) | "MTO says work is underway" |
| **Organizers** | Entered by hand, in [`content/works/`](content/works/) | "Removal confirmed underway" |
| **Trusted Bluesky accounts** (`TRUSTED_SOURCES` in [`src/shared/config.ts`](src/shared/config.ts)) | Automatically, every 3 minutes: their reposts and quote-posts of `#TOBikeLaneWatch` reports | "Confirmed on site" |
| Anyone else posting `#TOBikeLaneWatch` | Automatically | Shown, tagged "Unverified report" |

Crew reports show for 6 hours after the time they give (`REPORT_HOURS`).

### How trusted sources verify reports

| Trusted source does | Result |
|---|---|
| Reposts the post | Confirmed |
| Quote-posts it with a note | Confirmed, and the note is shown |
| Quote-posts it with `#cleared` | Cleared (crew gone) |
| Quote-posts it with `#notverified` | Hidden |
| Posts their own report with the hashtag | Confirmed |

## Run it locally

You need **Node 22.18+**.

```bash
npm install
npm run dev          # http://localhost:5173 — add ?demo for sample data
```

`npm run dev` runs the app and the Cloudflare Worker together. More commands, the project's structure and how to test are in [CONTRIBUTING.md](CONTRIBUTING.md). To change the info tab's text or add removal work without writing code, see [CONTENT.md](CONTENT.md).

## How it's hosted

The site is one Cloudflare Worker: the built app is served as static files, and the Worker adds `/api/status` and two timers.

| Timer | Job |
|---|---|
| every 3 min | Reads Bluesky and saves the reports and trusted sources |
| every 15 min | Downloads the City's road restrictions (~4 MB), keeps permits on the Bill 212 lanes, and saves them |

Results go into Cloudflare KV (binding `STATUS`, created automatically on the first deploy). `GET /api/status` returns them, cached for a minute. If the reports are missing or more than 20 minutes old, the app reads Bluesky directly.

**Check it's working:** open `/api/status`. `bluesky.checked` and `permits.checked` should be recent, and `errors` lists the last failure per job. `permits.data.review` lists other high-impact permits on the Bill 212 streets that didn't match removal wording: glance at it now and then.

**Free plan limits:** 10 ms of CPU per timer run, and 1,000 KV writes a day. The permit scan reads only the records on the corridor streets, and the Worker writes only when something changed (plus a heartbeat).

**Deploying:** `npm run build`, then `npx wrangler deploy`. Until cutover, the Worker is named `bikelanewatchto-v2`, so a deploy from this branch can't replace the live site. The cutover steps are in [the plan](docs/rewrite-plan.md#cutover).

## Keep it current

- **Removal work** the City's data doesn't show: add a file in [`content/works/`](content/works/) ([how](CONTENT.md#adding-a-stretch-of-removal-work)).
- **The info tab:** edit [`content/info/`](content/info/) and update each section's `updated:` date when you've checked it.
- **Which lanes are covered:** [`src/shared/corridors.json`](src/shared/corridors.json), with its sources. Rebuild the map after changing it: `npm run data:basemap` (Python 3; downloads about 97 MB of City data).
- **Permit wording:** if the City words a removal permit differently, it shows up in `review` first. Add the wording to `STRONG` in [`src/worker/permits.ts`](src/worker/permits.ts) with a test.

## Notes

- **Traffic cameras** and **livestreams** are parked. The Bluesky parser still recognizes stream posts, but the site drops them.
- **Moderation:** don't confirm posts that identify individual workers or show their faces.

## License

Code and text: [MIT](LICENSE). City of Toronto data (map, bike network, permits) stays under the Open Government Licence – Toronto. See [NOTICE.md](NOTICE.md), which also asks forks to use their own name and trusted sources.
