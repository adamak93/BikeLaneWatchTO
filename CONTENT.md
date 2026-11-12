# Editing the site's text

Every word on the **Get involved** and **Rights & info** tabs, and the note on the map, lives in plain text files in [`legacy/site/content/`](legacy/site/content/). You can change them without touching any code.

## The easy way: edit on GitHub

1. Open the file you want in [`legacy/site/content/`](legacy/site/content/) (see the list below).
2. Click the ✏️ pencil icon ("Edit this file").
3. Make your change. The **Preview** tab shows roughly how it will look.
4. Click **Commit changes…**, describe what you changed (for example "Add the new volunteer form"), choose **Create a new branch and start a pull request**, and confirm.
5. A developer reviews and publishes it. If something in the file breaks a rule below, an automatic check on the pull request says exactly which file and line, in plain English.

## Which file is which

| File | What it is |
|---|---|
| `involved/photo.md` | The photo at the top of Get involved, and its description. See "Photos" below |
| `involved/hero.md` | The top of the landing page: heading, intro and the two big buttons |
| `events/*.md` | One file per event (rides, rallies…), shown while they're listed in `events/list.txt`. See "Events" below |
| `involved/volunteer.md` | Volunteer links, and the Signal warning |
| `involved/donate.md` | Donation links |
| `involved/stay-updated.md` | Social accounts and chats to follow |
| `involved/key-dates.md` | The upcoming dates on the landing page |
| `involved/closed-lane.md` | "See a bike lane closed?" |
| `info/disclaimer.md` | The note at the top of the Rights & info tab |
| `info/emergency.md` | "Write this on your arm" and the "If police stop you, say" box |
| `info/what-to-bring.md` | What to bring (lights, N95 masks…), at the top of Rights & info |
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

## Photos

Photos live in [`legacy/site/media/`](legacy/site/media/). The photo at the top of Get involved is set in `involved/photo.md`:

```
---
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

Each event (a ride, a rally…) is its own file in [`legacy/site/content/events/`](legacy/site/content/events/). Every current and upcoming event gets a card under "Upcoming events" on the landing page and a pin on the map, and the soonest one gets the banner on every tab. Several can run at once. **Each one disappears by itself after its end time, and when there are none, the whole "Upcoming events" section disappears too.**

To add one:

1. Copy [`events/_template.md`](legacy/site/content/events/_template.md) to a new file named after the date and event, like `2026-11-27-critical-mass.md`.
2. Fill in the settings and the text (below).
3. Add the file's name as a new line in [`events/list.txt`](legacy/site/content/events/list.txt). That list is what the site reads; the check fails if a file isn't on it, or if it lists a file that doesn't exist.

Old events can stay until someone tidies up: they're hidden after they end, and the check reminds you they can be deleted (the file and its line in `list.txt`).

An event's settings say when and where:

```
---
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

That needs one line in `legacy/site/index.html`, so ask a developer, or see "Common changes" in [CONTRIBUTING.md](CONTRIBUTING.md). Write the new file first; the check fails until the file is placed on the page, so nothing gets forgotten.

These files use the same format as the upcoming version of the site, so they'll move across unchanged.
