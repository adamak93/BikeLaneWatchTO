# Editing the site's text

Every word on the **Get involved** and **Rights & info** tabs, and the note on the map, lives in plain text files in [`src/content/`](src/content/). You can change them without touching any code.

## The easy way: edit on GitHub

1. Open the file you want in [`src/content/`](src/content/) (see the list below).
2. Click the ✏️ pencil icon ("Edit this file").
3. Make your change. The **Preview** tab shows roughly how it will look.
4. Click **Commit changes…**, describe what you changed (for example "Add the new volunteer form"), choose **Create a new branch and start a pull request**, and confirm.
5. A developer reviews and publishes it. If something in the file breaks a rule below, an automatic check on the pull request says exactly which file and line, in plain English.

## Which file is which

**The folder is the page.** Every file in a folder is shown on that page, and the check fails if a page shows a file from another page's folder:

| Folder | Page |
|---|---|
| `involved/` | Get involved (the landing page) |
| `info/` | Rights & info |
| `map/` | Map |
| `events/` | One file per event: a card on Get involved and a pin on the map |

**The file's name says where it goes and how it looks:** `03-legal-help.section.md` is the third section on its page, about legal help, in the `section` layout.

- **The number** is its place on the page, top to bottom. The check fails if the numbers don't follow the order the page shows them in. Gaps are fine.
- **The name** is lowercase words joined by dashes.
- **The ending** before `.md` is its layout, and must match the `layout:` setting at the top of the file (see "Layouts" below). To change a layout, change both.
- Events are named by date instead: `2026-11-27-critical-mass.event.md`.

| File | Layout | What it is |
|---|---|---|
| `involved/01-photo.photo.md` | `photo` | The photo at the top of Get involved, and its description. See "Photos" below |
| `involved/02-hero.hero.md` | `hero` | The top of the landing page: heading, intro and the two big buttons |
| `events/*.md` | `event` | One file per event (rides, rallies…), shown until it ends. See "Events" below |
| `involved/03-volunteer.section.md` | `section` | Volunteer links, and the Signal warning |
| `involved/04-donate.section.md` | `section` | Donation links |
| `involved/05-stay-updated.section.md` | `section` | Social accounts and chats to follow |
| `involved/06-key-dates.timeline.md` | `timeline` | The upcoming dates on the landing page |
| `involved/07-closed-lane.boxed.md` | `boxed` | "See a bike lane closed?" |
| `info/01-disclaimer.section.md` | `section` | The note at the top of the Rights & info tab |
| `info/02-emergency.emergency.md` | `emergency` | "Write this on your arm" and the "If police stop you, say" box |
| `info/04-what-to-bring.section.md` | `section` | What to bring (lights, N95 masks…), at the top of Rights & info |
| `info/03-legal-help.section.md` | `section` | Legal help contacts |
| `info/05-rights.accordion.md` | `accordion` | Know your rights (the sections that open and close) |
| `info/06-removals.timeline.md` | `timeline` | The timeline and the organizations behind the legal fight |
| `info/07-verification.section.md` | `section` | How crew reports are verified (only shown while live reports are on) |
| `info/08-privacy.section.md` | `section` | Privacy |
| `info/09-footer.section.md` | `section` | The line at the very bottom |
| `map/01-note.section.md` | `section` | The note beside the map while live reports are off |
| `map/02-before-reporting.section.md` | `section` | The "check first" box at the top of the Report a crew form |

## Layouts

| `layout:` | Shows as |
|---|---|
| `section` | A heading (from `title`), the text, and "Last reviewed …". Most files |
| `timeline` | A section where numbered lists are timelines: `1. **Oct 13, 2026** What happened. [CBC](https://…)`. Every entry starts with a **bold date** and needs a source link |
| `accordion` | A section where each `###` heading and the text under it opens and closes |
| `boxed` | The heading, then the text inside a coloured box |
| `hero` | The top of the landing page: small eyebrow line, big heading, text, and a list of links as big buttons |
| `emergency` | "Write this on your arm": needs `eyebrow`, `number` and `phone`. A `###` starts the second box |
| `photo` | A photo. See "Photos" below |
| `event` | An event, only in `events/`. See "Events" below |

To change how a file looks, change its `layout:` and the ending of its name to match, then update the name where the page places it (`src/pages/`). Ask a developer if you're not sure.

## The settings at the top

Each file starts with a few settings between `---` lines:

```
---
layout: section
title: Legal help
id: legal-help
updated: 2026-10-29
---
```

- **layout**: how the section looks. Required. See "Layouts" above.
- **title**: the section's heading. Leave it out for text without a heading, like the disclaimer.
- **id**: used in links to the section, like `#info/legal-help`. Leave it alone unless you know a developer has agreed, because other pages may link to it.
- **updated**: shown as "Last reviewed …". **Change it to today's date (YYYY-MM-DD) whenever you check the section is still accurate**, even if you changed nothing. Leave it out where a date would look odd, like the volunteer links.
- `02-emergency.emergency.md` also has **eyebrow** (the line above the number), **number** (the number as shown) and **phone** (the same number as a link, like `tel:18002650451`).
- `02-hero.hero.md` also has **eyebrow**: the small line above the big heading.

## Writing the text

Plain Markdown, with a few patterns that turn into the site's layouts:

| Write this | Shows as |
|---|---|
| `**bold**`, `*italic*` | **bold**, *italic* |
| `[link text](https://example.com)` | a link. Web links must start with `https://` |
| `- **Name**: what they do [416-555-0100](tel:+14165550100)` | a row with a button on the right. Every item in the list must end with a link. Phone links look like `tel:+14165550100`; email like `mailto:name@example.com` |
| `1. **Oct 13, 2026** What happened. [CBC](https://…)` (in a `layout: timeline` file) | a timeline entry. **Every entry needs a source link**, so readers can check it |
| `- [Join the email list](https://…)` (in `02-hero.hero.md`) | a big button. The first one is green |
| `### Before you go` (in a `layout: accordion` file) | a section that opens and closes |
| `### Volunteer` (elsewhere) | a small group heading |
| `> **Careful.** Text…` | a highlighted warning box |
| `[More about the removals →](#info/removals)` | a link to another section of this site: `#` + tab (`involved`, `map` or `info`) + `/` + the section's id. On the site it becomes `/info#removals` |
| A blank line | a new paragraph |

HTML, images and tables aren't supported.

## Photos

Photos live in [`public/media/`](public/media/). The photo at the top of Get involved is set in `involved/01-photo.photo.md`:

```
---
layout: photo
id: involved-photo
image: /media/cyclists-sit-in-road-facing-police-line.jpg
imageSmall: /media/cyclists-sit-in-road-facing-police-line-1024.jpg
alt: At night, dozens of cyclists sit in the road among their bikes…
credit:
---
```

- **image**: the photo, about 2000 px wide. Name files with lowercase words joined by dashes that say what's in them, like `cyclists-ride-past-queens-park.jpg`.
- **imageSmall** (optional): the same photo about 1000 px wide, for phones. It keeps the page fast on mobile data.
- **alt**: what the photo shows, in a sentence, for people using screen readers: what's happening and who's there. Don't start with "Photo of". Required.
- **credit** (optional): who took it. Shown as "Photo: …" under the image. Ask before crediting anyone by name.
- Photos are wide and get cropped to a strip (about 3:1 on computers, 2:1 on phones), so keep the important part near the middle.
- **Before adding a photo, check faces.** Don't use photos where workers' faces can be seen, and think twice about protesters' faces: people have been arrested at these protests. Blur faces, or pick photos taken from behind.

## Events

Each event (a ride, a rally…) is its own file in [`src/content/events/`](src/content/events/). Every current and upcoming event gets a card under "Upcoming events" on the landing page and a pin on the map, and the soonest one gets the banner on every tab. Several can run at once. **Each one disappears by itself after its end time, and when there are none, the whole "Upcoming events" section disappears too.**

To add one:

1. Copy [`events/_template.event.md`](src/content/events/_template.event.md) to a new file named after the date and event, like `2026-11-27-critical-mass.event.md`.
2. Fill in the settings and the text (below).

That's all: every file in the folder is an event, except the template (files starting with `_` are skipped).

**Or make it on [atmo.rsvp](https://atmo.rsvp)**, signed in as the site's Bluesky account (`EVENTS_ACCOUNT` in `src/constants/config.ts`). It shows on the site within a few minutes, with no file and no push, and changes or cancellations there show up the same way. The card uses its name, times, address and description, with an **RSVP** button to its atmo.rsvp page; the pin is found from the street address (an event with no address gets no pin). It's labelled `Event` and has no emoji. When you want to choose the label, icon, banner text or cross streets, write a file instead.

Old events can stay until someone tidies up: they're hidden after they end, and the check reminds you they can be deleted.

An event's settings say when and where:

```
---
layout: event
title: Join the Critical Mass ride
kind: Ride
id: critical-mass
starts: 2026-10-30 18:00
ride: 2026-10-30 18:30
ends: 2026-10-30 21:00
place: Gwendolyn MacEwen Parkette, Walmer Rd & Lowther Ave
at: Walmer Rd & Lowther Ave
link: https://t.me/+z9WQXc7EZhIzZDQx
linkLabel: Updates on Telegram
banner: Critical Mass ride · Fri Oct 30 · meet 6 PM at Gwendolyn MacEwen Parkette
---
```

- **kind**: the short label on the card, the map pin and the side panel, so people can tell a ride or a rally from a talk or a town hall: `Ride`, `Rally`, `Talk`, `Town hall`… Leave it out and it says `Event`.
- **icon**: one emoji in the map pin's head, like `🎤` for a talk, `🗣️` for a town hall or `🚲` for a ride (optional; without it the pin has a plain white dot).
- **starts / ride / ends**: Toronto time, as `YYYY-MM-DD HH:MM` (24-hour). `ride` is optional: with it, the card says "Meet 6:00 PM · ride 6:30 PM"; without it, "Starts 7:00 PM". **After `ends`, the card, banner and map pin all disappear by themselves.**
- **place**: where to meet, as people should read it.
- **at**: the nearest intersection, which is where the map pin goes. Use the City's street names, like `Walmer Rd & Lowther Ave` or `Bloor St W & Spadina Ave`. The check tells you if it can't find it.
- For a spot that isn't at an intersection, replace `at` with **lat** and **lng**: right-click the spot in Google Maps, click the numbers at the top to copy them, and paste them as `lat: 43.66877` and `lng: -79.40591`.
- **link** and **linkLabel**: where updates are posted (optional).
- **banner**: the one line shown on every tab. Keep it short.
- **id**: a short name only this event uses, like `critical-mass-nov-27`. It's the event's link (`/#critical-mass-nov-27`), and people who closed one event's banner still see the next one's.

Below the settings, write the description and, for a ride or rally, a `### Bring` list. The check fails, saying which setting, if a date or the pin's position is off.

## Adding a new section

Write the new file in the folder of the page it goes on, named by its place on the page, a name and its layout (like `05-new-section.section.md`), with the same `layout:` at the top. If it goes between two files, renumber the files below it, or use a number in a gap. Placing it on the page needs one line of code (`src/pages/`), so ask a developer, or see "Common changes" in [CONTRIBUTING.md](CONTRIBUTING.md). The check fails until the file is placed on its page, so nothing gets forgotten.

## Checking your change on your computer

Optional; the check on GitHub does the same. With the site set up locally (see [CONTRIBUTING.md](CONTRIBUTING.md)):

- `npm run dev` shows the site at http://localhost:5173/ and updates as you save.
- `npm run check` runs the checks and says which file and line breaks a rule.
