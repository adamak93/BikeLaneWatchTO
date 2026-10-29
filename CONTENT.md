# Editing the site's text

Every word on the **Get involved** and **Rights & info** tabs, and the note on the map, lives in plain text files in [`site/content/`](site/content/). You can change them without touching any code.

## The easy way: edit on GitHub

1. Open the file you want in [`site/content/`](site/content/) (see the list below).
2. Click the ✏️ pencil icon ("Edit this file").
3. Make your change. The **Preview** tab shows roughly how it will look.
4. Click **Commit changes…**, describe what you changed (for example "Add the new volunteer form"), choose **Create a new branch and start a pull request**, and confirm.
5. A developer reviews and publishes it. If something in the file breaks a rule below, an automatic check on the pull request says exactly which file and line, in plain English.

## Which file is which

| File | What it is |
|---|---|
| `involved/hero.md` | The top of the landing page: heading, intro and the two big buttons |
| `involved/volunteer.md` | Volunteer links, and the Signal warning |
| `involved/donate.md` | Donation links |
| `involved/stay-updated.md` | Social accounts and chats to follow |
| `involved/key-dates.md` | The upcoming dates on the landing page |
| `involved/closed-lane.md` | "See a bike lane closed?" |
| `info/disclaimer.md` | The note at the top of the Rights & info tab |
| `info/emergency.md` | "Write this on your arm" and the "If police stop you, say" box |
| `info/legal-help.md` | Legal help contacts |
| `info/rights.md` | Know your rights (the sections that open and close) |
| `info/removals.md` | The timeline and the organizations behind the legal fight |
| `info/verification.md` | How crew reports are verified (only shown while live reports are on) |
| `info/privacy.md` | Privacy |
| `info/footer.md` | The line at the very bottom |
| `map/note.md` | The note beside the map while live reports are off |
| `map/before-reporting.md` | The "check first" box at the top of the Report a crew form |

## The settings at the top

Each file starts with a few settings between `---` lines:

```
---
title: Legal help
id: legal-help
updated: 2026-10-29
---
```

- **title**: the section's heading. Leave it out for text without a heading, like the disclaimer.
- **id**: used in links to the section, like `#info/legal-help`. Leave it alone unless you know a developer has agreed, because other pages may link to it.
- **updated**: shown as "Last reviewed …". **Change it to today's date (YYYY-MM-DD) whenever you check the section is still accurate**, even if you changed nothing. Leave it out where a date would look odd, like the volunteer links.
- **accordion: true** (only in `rights.md`): makes each `###` heading a section that opens and closes.
- `emergency.md` also has **eyebrow** (the line above the number), **number** (the number as shown) and **phone** (the same number as a link, like `tel:18002650451`).
- `hero.md` also has **eyebrow**: the small line above the big heading.

## Writing the text

Plain Markdown, with a few patterns that turn into the site's layouts:

| Write this | Shows as |
|---|---|
| `**bold**`, `*italic*` | **bold**, *italic* |
| `[link text](https://example.com)` | a link. Web links must start with `https://` |
| `- **Name**: what they do [416-555-0100](tel:+14165550100)` | a row with a button on the right. Every item in the list must end with a link. Phone links look like `tel:+14165550100`; email like `mailto:name@example.com` |
| `1. **Oct 13, 2026** What happened. [CBC](https://…)` | a timeline entry. **Every entry needs a source link**, so readers can check it |
| `- [Join the email list](https://…)` (in `hero.md`) | a big button. The first one is green |
| `### Before you go` (in `rights.md`) | a section that opens and closes |
| `### Volunteer` (elsewhere) | a small group heading |
| `> **Careful.** Text…` | a highlighted warning box |
| `[More about the removals →](#info/removals)` | a link to another section of this site: `#` + tab (`involved`, `map` or `info`) + `/` + the section's id. On the site it becomes `/info#removals` |
| A blank line | a new paragraph |

HTML, images and tables aren't supported.

## Adding a new section

That needs one line in `site/index.html`, so ask a developer, or see "Common changes" in [CONTRIBUTING.md](CONTRIBUTING.md). Write the new file first; the check fails until the file is placed on the page, so nothing gets forgotten.

These files use the same format as the upcoming version of the site, so they'll move across unchanged.
