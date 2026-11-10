# The CMS (Pages CMS)

[Pages CMS](https://pagescms.org) gives volunteers forms for editing the site's words, events and photos, instead of editing files on GitHub. It's an editor, not a database: it reads and saves the same files in [`site/content/`](site/content/) that [CONTENT.md](CONTENT.md) describes, and every save is a normal Git commit. Nothing about the site depends on it. Drop it and the files are still there, editable on GitHub as before. The React rewrite reads the same files, so the CMS carries over too.

What's set up here:

- **[`.pages.yml`](.pages.yml)**: one form per content file, grouped by tab, and the Events folder. It lists every setting each file has, with the same rules as CONTENT.md (required fields, `https://` links, the event id format…), which Pages CMS checks on its server before saving.
- **The settings reader** in [`site/js/content/markdown.js`](site/js/content/markdown.js) reads the settings whichever way they were saved: as people write them, or as YAML from the CMS (long values wrapped onto the next line, quotes, `null`).
- **Events show without a list.** The site used to read `events/list.txt`, which the CMS can't update. Now [`tools/build-content.mjs`](tools/build-content.mjs) writes `content/events/index.json` at every deploy (the `build` step in [`wrangler.jsonc`](wrangler.jsonc)), so an event shows as soon as its file exists.
- **Checks on every push** ([`tools/check.mjs`](tools/check.mjs), run by GitHub Actions) catch what a form can't: street names for map pins, links between sections, photo files, and two that matter more with more editors:
  - **no photo carries GPS location** (phones record where a photo was taken; on protest photos that can identify people, and neither GitHub nor the CMS removes it)
  - **the number to write on your arm matches Legal help** (it's in two files; an edit to one, or a tampered edit, would show two different numbers)

## How edits go live: save, preview, publish (no pull requests)

1. **Save.** An editor saves in Pages CMS. It commits to the `content` branch, the draft. Nothing changes on the live site.
2. **Preview.** About a minute later, Cloudflare has built the draft at **https://content-bikelanewatchto.mail-0db.workers.dev**: the whole site, map included, with the draft's changes. (Every branch gets a preview; `content`'s is the one editors use. Previews show the live reports and permits, and don't run the Worker's timers.)
3. **Publish.** When it looks right, the editor presses **Publish to the live site** in Pages CMS and confirms. [`publish-content.yml`](.github/workflows/publish-content.yml) runs the checks on that exact draft and, if they pass, moves `main` to it. Cloudflare publishes `main` as usual, a minute or two later.
4. **If a check fails**, nothing is published and the live site stays as it was. The run in the repository's Actions tab says which file and line; fix it, save, and press Publish again.

Publishing puts **everything** saved on the draft live, including other editors' unpublished changes, so look at the preview first. The run's summary lists what it published and who pressed the button.

[`sync-content.yml`](.github/workflows/sync-content.yml) merges `main` back into `content` whenever code changes land on `main`, so the draft always starts from the current site.

GitHub only lets a workflow be started by a button once it's on `main`, so Publish works after this setup is merged.

## Set it up

1. **Protect `main`** (next section). Do this before inviting anyone.
2. Create a `content` branch from `main`. CMS edits go there.
3. Go to [app.pagescms.org](https://app.pagescms.org), sign in with GitHub, and install the Pages CMS GitHub App. When GitHub asks which repositories, choose **Only select repositories → BikeLaneWatchTO**, not all of them.
4. Open the repository in Pages CMS and switch to the `content` branch.
5. Invite editors by email from the repository's collaborators page in Pages CMS. They sign in with that email and don't need a GitHub account.
6. Try it: edit a section, check it on the preview, press Publish, and check the change is live a few minutes later. Then save a deliberate mistake (an `http://` link), press Publish, and check it's held back.

## Keeping it safe

The worst realistic outcomes aren't a defaced page. They're a quiet edit to the legal aid number, a link swapped for a look-alike, or a photo that identifies someone. Editors see their own changes on the preview before publishing, but nobody else has to approve them, so the safety net is the checks, a short list of editors, and a history that makes any edit easy to see and undo.

**Nothing unchecked reaches `main`.** Cloudflare publishes `main` as soon as it changes. On GitHub, Settings → Rules → Rulesets → "Protect main", with:

- **Require status checks to pass**: **check** (from GitHub Actions). A commit can only become `main` once it has passed; the Publish workflow runs it on the draft, which is what lets it publish without a pull request
- **Block force pushes** and **Restrict deletions**
- **Bypass list**: Repository admin, so maintainers can still push code to `main` directly. If you edit in Pages CMS yourself, stay on the `content` branch: as an admin, your saves to `main` would skip the checks

Don't add "Require a pull request": that would stop the Publish button.

**What the checks catch.** Everything in CONTENT.md's rules: broken links between sections, links that aren't `https://`, street names the map can't find, photos without alt text or with GPS location, and the arm number not matching Legal help. They can't tell a real phone number from a wrong one, or a genuine link from a look-alike, so:

- **Watch the changes.** Every edit is a commit with the editor's name, listed in the `content` branch's history on GitHub (Code → branch `content` → Commits). Look through it now and then, especially changes to `info/` (phone numbers, legal contacts) and photos. The "Publish content" runs in the Actions tab list what each one published and who pressed Publish.
- **Undo is one click.** On a bad commit in GitHub, "Revert" makes a new commit that undoes it; publishing it is the same as any edit.

**What editors can and can't touch.** Pages CMS only saves to the paths listed in `.pages.yml`: `site/content/` and photos in `site/media/`. Editors can't reach `config.js` (trusted sources, the live-reports switch), the Worker, `index.html` or the CMS config. People invited by email can't change the CMS settings at all. A GitHub user with write access to the repo can still change anything through GitHub itself, so keep that list short.

**Even a bad edit can't run code.** Content files are never inserted into the page as HTML: every piece of text is escaped, links can only be `https:`, `tel:`, `mailto:` or a section of this site, and the page's Content-Security-Policy blocks inline scripts. A bad edit can mislead, which is why the editor list stays short, but it can't take over the page or visitors' browsers.

**Accounts.** Turn on two-factor authentication for every GitHub account with write access, and remove editors in Pages CMS when they stop volunteering. Ask editors not to use a shared email.

**The hosted app is a third party.** Installing the GitHub App lets app.pagescms.org read and write this one repository's contents. It's open source (MIT). If that isn't acceptable, it can be self-hosted: it needs a PostgreSQL database and your own GitHub App. See their docs. The setup in this repository works either way.

## Notes

- **Text fields are plain Markdown boxes**, not the rich-text editor. The site's layouts depend on exact patterns (a list item ending in a link becomes a contact row, `1. **Oct 13, 2026** …` becomes a timeline entry), and a rich-text editor may rewrite them on save. Each box's description says which patterns apply, and the checks catch mistakes.
- **Section ids are read-only** in the forms, because links point at them.
- **Settings without a form field are kept** when saving (`settings.content.merge` in `.pages.yml`). The only one today is `accordion: true` in Know your rights, deliberately not editable.
- **New event files are named after their id**, like `critical-mass-nov-27.md`. Older ones start with the date. Both work.
- **The map's hand-made layers are forms too**: "Map · Lanes at risk and removed" (`content/map/lanes.yml`) and "Map · Removal work" (`content/map/removal-work.yml`). Each row is a street and two cross streets, drawn along the real street; changing a lane's status from At risk to Removed turns it from amber to dashed red. At deploy, `tools/build-content.mjs` places every row in `content/map/layers.json`, which the map draws and the Worker reads to decide which City permits are on the lanes, so the two can't disagree.
