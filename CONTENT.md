# Editing the site's text

The words on the **Rights & info** tab, and the stretches of removal work entered by hand, live in plain text files in the [`content/`](content/) folder. You can change them without touching any code.

## The easy way: edit on GitHub

1. Open the file you want in [`content/info/`](content/info/) (the Rights & info tab) or [`content/works/`](content/works/) (removal work).
2. Click the ✏️ pencil icon ("Edit this file").
3. Make your change. The **Preview** tab shows roughly how it will look.
4. Click **Commit changes…**, describe what you changed (for example "Update duty counsel hours"), choose **Create a new branch and start a pull request**, and confirm.
5. A developer reviews and publishes it. If something in the file breaks a rule below, an automatic check on the pull request says exactly which file and line, in plain English.

## Which file is which

| File | What it is |
|---|---|
| `info/disclaimer.md` | The note at the top of the tab |
| `info/emergency.md` | "Write this on your arm" and the "If police stop you, say" box |
| `info/legal-help.md` | Legal help contacts |
| `info/get-involved.md` | Volunteer, stay updated, on-site chat |
| `info/rights.md` | Know your rights (the sections that open and close) |
| `info/removals.md` | The timeline and the organizations behind the legal fight |
| `info/verification.md` | Where the information comes from |
| `info/privacy.md` | Privacy |
| `info/footer.md` | The line at the very bottom |
| `works/*.md` | One file per stretch of removal work (see below) |

## The settings at the top

Each file starts with a few settings between `---` lines:

```
---
title: Legal help
id: legal-help
updated: 2026-10-27
---
```

- **title**: the section's heading.
- **id**: used in links to the section (`#info/legal-help`). Leave it alone unless you know a developer has agreed.
- **updated**: shown as "Last reviewed …". **Change it to today's date (YYYY-MM-DD) whenever you check the section is still accurate**, even if you changed nothing.

## Writing the text

Plain Markdown, with a few patterns that turn into the site's layouts:

| Write this | Shows as |
|---|---|
| `**bold**`, `*italic*` | **bold**, *italic* |
| `[link text](https://example.com)` | a link. Web links must start with `https://` |
| `- **Name**: what they do [416-555-0100](tel:+14165550100)` | a contact row with a tap-to-call button on the right. Every item in the list must end with a link. Phone links look like `tel:+14165550100`; email like `mailto:name@example.com` |
| `1. **Oct 13, 2026** What happened. [CBC](https://…)` | a timeline entry. **Every entry needs a source link**, so readers can check it |
| `### Before you go` (in `rights.md`) | a section that opens and closes |
| `### Volunteer` (elsewhere) | a small group heading |
| `> **Careful.** Text…` | a highlighted warning box |
| A blank line | a new paragraph |

HTML, images and tables aren't supported.

## Adding a stretch of removal work

City permits appear on the map automatically. Use `content/works/` for work the City's data doesn't show: a Ministry of Transportation notice, or something organizers have confirmed on site.

1. Copy [`works/_template.md`](content/works/_template.md) to a new file named after the stretch, like `bloor-dufferin-to-ossington.md`.
2. Fill in the settings at the top:

```
---
street: Bloor St W
from: Dufferin St
to: Ossington Ave
source: organizers
link: https://example.com/notice
start: 2026-11-02
end:
confirmed: 2026-10-27
---

One or two sentences about the work.
```

- **street, from, to**: use the City's spelling exactly, like `Bloor St W`, `Royal York Rd`, `Ossington Ave`. The check fails if a cross street can't be found on the map.
- **source**: `mto` (a Ministry of Transportation notice) or `organizers` (confirmed by organizers). This decides what the site claims: organizers show as "Removal confirmed underway", MTO as "MTO says work is underway".
- **link**: required. Where people can check it for themselves.
- **start / end**: dates as YYYY-MM-DD. Leave `end` empty if it isn't known. Before `start` it shows as Scheduled; after `end` it disappears.
- **confirmed**: the last day someone checked this entry is still accurate. Update it when you re-check.

If a City permit covers exactly the same stretch, the site shows them as one entry, listing both sources.
