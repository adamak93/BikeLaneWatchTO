# Pages CMS: research notes and decisions

What we found while testing [Pages CMS](https://pagescms.org) as the editor for this site, what we changed to make it work, and what's still open. [CMS.md](CMS.md) is the how-to for using and setting it up; this file is the why.

Branch: `cms-pages-research` (research and development). `content` is the CMS's draft branch, branched from it. Nothing here is on `main` yet.

| Commit | What |
|---|---|
| `f954204` | CMS config, YAML-safe settings reader, editable map lanes, file renames, new checks |
| `4c3b6b0` | Cloudflare branch previews fixed, publishing workflows |
| `68f4d52` | Publish button (save → preview → publish, no pull requests) |

## Verdict so far

Pages CMS fits. It's a form editor over files in the GitHub repo: no database, no content API, every save is a Git commit, MIT licensed. The site already kept its words in `site/content/`, so the CMS only needed a config file and a few compatibility fixes. Dropping it later loses nothing: the files stay, editable on GitHub. The React rewrite (v3) reads the same files.

Not yet tested end to end, because three steps are waiting (see "Open items"): the pull-request rule on `main`, merging into `main`, and installing the Pages CMS app.

## What Pages CMS actually does (read from its source)

Their docs are thin, so these come from the code at [github.com/pages-cms/pages-cms](https://github.com/pages-cms/pages-cms):

- **Settings are saved with the `yaml` npm package's defaults** (`lib/serialization.ts`). Long values wrap onto indented lines at 80 characters, empty values become `null`, values with `: ` or a leading `"` get quoted. Our old settings reader understood none of that: the photo's alt text would have been cut off and an empty credit shown as "Photo: null".
- **A save drops any setting that has no form field**, unless `settings.content.merge: true` (`app/api/.../files/[path]/route.ts`). We turned it on as a safety net, and gave every setting a field anyway.
- **It can only save to paths listed in `.pages.yml`**, with the listed file extension, and it checks `required` and `pattern` rules on its own server before saving. So the config is a real boundary, not just a form layout.
- **Editors can be invited by email, without GitHub accounts.** Only GitHub users can change the CMS settings. Access is per repository: no per-section roles, so anyone invited can edit everything in `.pages.yml`.
- **It respects branch protection.** If `main` requires pull requests, it refuses to save there and says to use another branch.
- **Buttons (`actions`) start a GitHub workflow** with `workflow_dispatch`, passing one input, `payload` (JSON: who pressed it, which branch, which entry). `ref: current` runs the workflow file from the branch the editor is on. GitHub only allows dispatching a workflow that exists on the default branch.
- **There is no preview feature**, and field descriptions are plain text (a URL in one isn't clickable).
- **Filenames for new entries** can use `{year}`, `{month}`, `{day}`, `{primary}` or any field, slugified (`lib/schema.ts`). New events are named `{id}.md`.
- **The rich-text editor** can save Markdown or HTML. We use plain text boxes instead, because the site's layouts depend on exact Markdown patterns that a rich-text editor might rewrite. Untested either way.
- **Config parsing** uses `yaml` without merge keys, so `<<:` in `.pages.yml` would be read as a field name and rejected. Plain aliases (`*id`) work.

## What we changed, and why

**Content files renamed** after what they show, in folders per tab: `info/emergency.md` → `info/write-on-your-arm.md`, `involved/hero.md` → `intro.md`, and eight more. Section ids didn't change, so links still work. v3 lists files by name in `src/components/content/files.ts` and will need the same renames.

**Settings reader** (`site/js/content/markdown.js`) reads both hand-written `name: value` lines and everything the `yaml` package writes. Tested by running all 22 content files through Pages CMS's exact parse-and-save code: the site reads every one identically. Hand-written values the CMS would misread (an unquoted `: `, ` #`, a leading `*`) fail the check with the fix. `parseRecords()` reads YAML lists the same way, for the map files.

**Events without a list.** The site read `events/list.txt`, which the CMS can't update, so new events would never have shown. `tools/build-content.mjs` now writes `content/events/index.json` at every deploy (`build.command` in `wrangler.jsonc`, confirmed running on Cloudflare), in `npm run release`, and on the fly in `npm run dev`.

**The map's hand-made layers became data.**
- `content/map/lanes.yml`: the lanes at risk and removed, one row per stretch (street, from, to, status, since, note, source). Replaces `threatened()` in the basemap build script. At risk is amber with a dark edge, removed is dashed red. Empty from/to means the whole street (the Queen's Park crescents start and end on Queen's Park, so they can't be "between two cross streets").
- `content/map/removal-work.yml`: hand-entered removal work. Replaces `ACTIVE_WORKS` in `config.js`.
- At deploy, `build-content.mjs` places every row on the street network into `content/map/layers.json`. The map draws it; the Worker reads it to keep City permits within 100 m of a listed stretch, replacing the hand-tuned lat/lng limits (`CORRIDORS`) in `worker/permits.js`. The map and the permit filter can't disagree any more.
- The 9 starting rows reproduce the old at-risk lines (lengths match the basemap), except Yonge now ends at Millwood Rd as in the RFP, and the crescents are drawn in full.
- The basemap still has the old at-risk lines; the map reader now draws them as ordinary bike lanes, so no rebuild is needed.

**New checks** (`tools/check.mjs`):
- every lane and removal-work row can be placed on the map (typos fail with the line and a fix)
- no photo carries GPS location (phones record it; on protest photos it can identify people; neither GitHub nor the CMS strips it)
- the number to write on your arm matches Legal help (it's in two files; one edit, or a tampered edit, would show two numbers)

**`.pages.yml`**: a form for every content file, the Events folder, the two map lists, and the Publish button. Validated against Pages CMS's own Zod schema (`lib/config-schema.ts`); every field rule mirrors CONTENT.md.

## Publishing: no pull requests

Decided: editors publish themselves, without pull requests, but nothing unchecked goes live.

1. **Save**: commits to `content` (the draft). Live site unchanged.
2. **Preview**: Cloudflare builds `content` at https://content-bikelanewatchto.mail-0db.workers.dev about a minute later.
3. **Publish**: the "Publish to the live site" button runs `.github/workflows/publish-content.yml`, which runs the checks on the exact draft commit (job named `check`) and, if they pass, moves `main` to it. Cloudflare publishes `main` as usual.

`sync-content.yml` merges `main` back into `content` when code changes land on `main`.

The ruleset on `main` ("Protect main", created this session): require the `check` status check, block force pushes and deletion, repository admins can bypass. The "Require a pull request" rule must be turned off for Publish to work; the permission system blocked us from doing it, so it's a manual step.

Rejected along the way:
- **Pull requests with review**: safest, but too much friction for editors.
- **Publish automatically on every save** (built, then replaced): no chance to look at the preview first.
- **Pages CMS saving straight to `main`**: Cloudflare would publish before the checks finish.

## Cloudflare previews

- Cloudflare builds non-`main` branches with `wrangler preview` (open beta). It refused to run without a `previews` block in `wrangler.jsonc`, so every branch build had been failing (`v3`, `feature/camera-rework` too). Fixed.
- Previews don't inherit bindings: the KV store is listed again inside `previews`. Safe, because the Worker only writes to KV from its timers, and previews don't run timers.
- So the preview shows the live Worker's permits, which still use the old street filter until this is merged.
- Wrangler's sign-in can't read build logs (its permissions don't include Workers Builds); logs are in the dashboard, under the build's "Details" link from the GitHub check.

Decided for previews: **one bookmarked link plus a "Draft" banner**, the least friction for editors and admins. Rejected: rotating the preview address daily (more work for everyone, still leaks through whatever shares the link). Kept in reserve: Cloudflare Access login on preview addresses, if a draft ever has to stay private.

## Security model

The realistic risks are a quiet wrong phone number, a look-alike link, or a photo that identifies someone, not a defaced page. Without review, the protection is:

- the checks (links, street names, photo GPS, the arm number)
- Pages CMS can only write `site/content/` and `site/media/`, never `config.js`, the Worker or `index.html`
- the site never inserts content as HTML, and allows only `https:`, `tel:`, `mailto:` and in-site links, with a strict Content-Security-Policy
- a short editor list, two-factor authentication for GitHub accounts with write access
- every edit is a credited commit; GitHub's Revert undoes one
- the hosted app is a third party with write access to this one repository; it can be self-hosted (PostgreSQL + your own GitHub App)

## Open items

**Before it can go live**
- [ ] Turn off "Require a pull request" in the ruleset on `main` (GitHub → Settings → Rules → Rulesets).
- [ ] Merge `cms-pages-research` into `main`.
- [ ] Install the Pages CMS GitHub App on this repository only, and try save → preview → Publish.

**Verify after merging**
- [ ] The Publish workflow's push to `main` triggers Cloudflare's production build (expected: Cloudflare learns of pushes through its GitHub app, not Actions).
- [ ] The live Worker reads `content/map/layers.json` from its static files in the timer, and `/api/status` shows no permit errors.
- [ ] A deliberate mistake (an `http://` link) is held back by Publish.

**Small, agreed or likely**
- [ ] "Draft preview" banner on preview addresses, and keep them out of search engines.
- [ ] Mark which lanes are actually removed (rows start as "at risk").
- [ ] Port to v3: file names, the YAML settings reader, the event index, drawing lanes from `layers.json`.

**Questions still open**
- [ ] Adding entries to list sections (volunteer links, contacts, key dates) is typing a Markdown line in a text box today. Structured "Add item" lists are possible; see below.
- [ ] Adding a whole new section still needs a developer (one line in `index.html`).
- [ ] Does the rich-text editor keep our Markdown patterns? Untested; text boxes work.

## Adding entries and editing the map

**What editors can do today**
- **Events**: add, edit and delete freely (a collection: "Add entry"). Each one shows until it ends.
- **The map**: add, edit, remove and reorder rows in "Map · Lanes at risk and removed" and "Map · Removal work". Each row is a street plus two cross streets, drawn along the real street. Changing status flips amber to dashed red. Editors can't draw lines or drop pins by hand: everything is placed by street names, and the check catches names it can't find. Event pins come from the event's intersection, or latitude and longitude.
- **Volunteer, Donate, Stay updated, Legal help, Key dates, the removals timeline**: add an entry by typing a new line in the Text box in the documented pattern, like `- **Name**: what it is [Button](https://…)`. It works, and the check catches mistakes, but it's the least friendly part.

**Possible next step: "Add item" lists for those sections.** Move each list out of the text into a structured list in the file's settings, so the form shows one row per entry (name, description, link, button text) with Add, Remove and drag-to-reorder:

```yaml
---
title: Volunteer
id: volunteer
items:
  - name: Join the email list
    description: Updates and calls to action from the organizers.
    link: https://actionnetwork.org/forms/get-involved-194
    label: Sign up
---
```

The page would render exactly as now. Needs: the settings reader to read a list inside the settings (it reads top-level lists already), the renderer to build the same contact rows and timeline entries from it, the checks, the CMS fields, and the same in v3. Free text (warnings, notes) stays in the Text box.

**Possible: new sections without a developer.** An "Extra sections" folder per tab (like Events), shown in order at the bottom of the tab. Editors could add a whole section; developers keep control of the fixed layout above it.
