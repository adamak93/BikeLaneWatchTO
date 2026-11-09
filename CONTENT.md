# Editing the site's text

Every word on the **Get involved** and **Rights & info** tabs, and the note on the map, lives in plain text files in [`site/content/`](site/content/). You can change them without touching any code: on GitHub (below), or with forms in the CMS once it's set up (see [CMS.md](CMS.md)). Both edit the same files.

The folders follow the site's tabs (`involved/`, `info/`, `map/`, `events/`), and each file is named after what it shows, so `info/write-on-your-arm.md` is the number to write on your arm.

## The easy way: edit on GitHub

1. Open the file you want in [`site/content/`](site/content/) (see the list below).
2. Click the ✏️ pencil icon ("Edit this file").
3. Make your change. The **Preview** tab shows roughly how it will look.
4. Click **Commit changes…**, describe what you changed (for example "Add the new volunteer form"), choose **Create a new branch and start a pull request**, and confirm.
5. A developer reviews and publishes it. If something in the file breaks a rule below, an automatic check on the pull request says exactly which file and line, in plain English.

## Which file is which

| File | What it is |
|---|---|
| `involved/top-photo.md` | The photo at the top of Get involved, and its description. See "Photos" below |
| `involved/intro.md` | The top of the landing page: heading, intro and the two big buttons |
| `events/*.md` | One file per event (rides, rallies…), shown until it ends. See "Events" below |
| `involved/volunteer.md` | Volunteer links, and the Signal warning |
| `involved/donate.md` | Donation links |
| `involved/stay-updated.md` | Social accounts and chats to follow |
| `involved/key-dates.md` | The upcoming dates on the landing page |
| `involved/see-a-closed-lane.md` | "See a bike lane closed?" |
| `info/not-legal-advice.md` | The note at the top of the Rights & info tab |
| `info/write-on-your-arm.md` | "Write this on your arm": the legal aid number, and the "If police stop you, say" box. The same number is the first entry in `legal-help.md`; the check fails until both match |
| `info/what-to-bring.md` | What to bring (lights, N95 masks…), at the top of Rights & info |
| `info/legal-help.md` | Legal help contacts |
| `info/know-your-rights.md` | Know your rights (the sections that open and close) |
| `info/about-the-removals.md` | The timeline and the organizations behind the legal fight |
| `info/how-reports-are-verified.md` | How crew reports are verified (only shown while live reports are on) |
| `info/privacy.md` | Privacy |
| `info/footer.md` | The line at the very bottom |
| `map/note-while-reports-are-off.md` | The note beside the map while live reports are off |
| `map/report-form-check-first.md` | The "check first" box at the top of the Report a crew form |
| `map/lanes.yml` | The lanes at risk (amber) and removed (dashed red) on the map. See "The map" below |
| `map/removal-work.yml` | Removal work you know about before the City's permit shows up. See "The map" below |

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
- **accordion: true** (only in `info/know-your-rights.md`): makes each `###` heading a section that opens and closes.
- `write-on-your-arm.md` also has **eyebrow** (the line above the number), **number** (the number as shown) and **phone** (the same number as a link, like `tel:18002650451`).
- `intro.md` also has **eyebrow**: the small line above the big heading.

Put a value in "double quotes" if it has a colon followed by a space (`title: "Bloor St W: Clissold Rd to Royal York Rd"`), a space followed by `#`, or starts with a symbol like `*`, `@` or `-`. Without quotes the CMS would read it differently, so the check asks for them. Files saved by the CMS may also wrap long values onto the next line, indented, or write an empty value as `null`: that's fine, and reads the same.

## Writing the text

Plain Markdown, with a few patterns that turn into the site's layouts:

| Write this | Shows as |
|---|---|
| `**bold**`, `*italic*` | **bold**, *italic* |
| `[link text](https://example.com)` | a link. Web links must start with `https://` |
| `- **Name**: what they do [416-555-0100](tel:+14165550100)` | a row with a button on the right. Every item in the list must end with a link. Phone links look like `tel:+14165550100`; email like `mailto:name@example.com` |
| `1. **Oct 13, 2026** What happened. [CBC](https://…)` | a timeline entry. **Every entry needs a source link**, so readers can check it |
| `- [Join the email list](https://…)` (in `intro.md`) | a big button. The first one is green |
| `### Before you go` (in `know-your-rights.md`) | a section that opens and closes |
| `### Volunteer` (elsewhere) | a small group heading |
| `> **Careful.** Text…` | a highlighted warning box |
| `[More about the removals →](#info/removals)` | a link to another section of this site: `#` + tab (`involved`, `map` or `info`) + `/` + the section's id. On the site it becomes `/info#removals` |
| A blank line | a new paragraph |

HTML, images and tables aren't supported.

## Photos

Photos live in [`site/media/`](site/media/). The photo at the top of Get involved is set in `involved/top-photo.md`:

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

Each event (a ride, a rally…) is its own file in [`site/content/events/`](site/content/events/). Every current and upcoming event gets a card under "Upcoming events" on the landing page and a pin on the map, and the soonest one gets the banner on every tab. Several can run at once. **Each one disappears by itself after its end time, and when there are none, the whole "Upcoming events" section disappears too.**

To add one:

1. Copy [`events/_template.md`](site/content/events/_template.md) to a new file named after the date and event, like `2026-11-27-critical-mass.md`.
2. Fill in the settings and the text (below).

That's all: the site lists the files in this folder each time it's published, so a new file shows up by itself.

Old events can stay until someone tidies up: they're hidden after they end, and the check reminds you they can be deleted.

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

## The map

The lanes at risk and removed, and removal work entered by hand, are lists in `map/lanes.yml` and `map/removal-work.yml`. In the CMS they're forms ("Map · Lanes at risk and removed" and "Map · Removal work") with one row per stretch. On GitHub, each row looks like this, with two spaces before every line after the first:

```
- street: Bloor St W
  from: Royal York Rd
  to: Yonge St
  status: at risk
  since: ""
  note: ""
  source: https://www.cycleto.ca/what_happens_next_with_torontos_bike_lanes
```

- **street, from, to**: the street and the cross streets at each end, in the City's names (`Bloor St W`, `Royal York Rd`). The map draws the lane along the real street between them. For a lane that's the whole street, like `Queen's Park Cres E`, leave `from` and `to` empty (`""`).
- **status**: `at risk` (amber) or `removed` (dashed red). When a stretch is removed, change its status, set **since** to the day (like `2026-11-20`), and add a **source**. To mark only part of a stretch removed, split it into two rows at a cross street.
- **note** and **source**: shown when someone taps the lane. Optional; the source must start with `https://`.
- Removal work rows have **street**, **from**, **to**, **title**, **start**, **end** (it disappears after this day), **details** and **source**. A row with the same street and cross streets as a City permit adds your details and link to it.

The streets in `lanes.yml` are also the ones the site watches for City permits, so a lane added here gets its City work and removal permits on the map too. The check says which row and why if a street or cross street can't be found; until it's fixed, that row is left off the map.

## Adding a new section

That needs one line in `site/index.html`, so ask a developer, or see "Common changes" in [CONTRIBUTING.md](CONTRIBUTING.md). Write the new file first; the check fails until the file is placed on the page, so nothing gets forgotten.

These files use the same format as the upcoming version of the site, so they'll move across unchanged.
