# Accuracy audit

Status: **first pass, Oct 27, 2026. Needs your review.** Slice 1 of [the rewrite plan](rewrite-plan.md). Every judgement call made during this pass is marked **Decide**: change any of them and the code follows (most are one line).

## What was checked, and how

| Area | Source checked |
|---|---|
| Which bike lanes the law covers | The text of s. 195.6 of the Highway Traffic Act, as quoted in *Cycle Toronto et al. v. Ontario (Attorney General)*, Ontario Superior Court, July 30, 2025 (paras 26–30, 106). The e-Laws site only renders with JavaScript, so the statute wasn't read there directly. |
| Where those lanes physically are | City of Toronto Open Data, Cycling Network, downloaded Oct 27, 2026. |
| What the City's permits say | A snapshot of the City's road-restrictions feed, Oct 27, 2026 (3.6 MB, 58 records on the corridor streets). |
| Machine-readable MTO data | Ontario 511's public API. |
| Hand-written text | The info tab, the timeline and v1's `ACTIVE_WORKS`. |

**Still needed from you: your list of what's wrong on the live site.** This pass found the problems below from the data; it can't know what you've seen on the ground.

## Findings

### 1. The map missed two of the streets the law now covers

The law was amended on **June 5, 2025**: it now says "reconfigure" instead of "remove", and it **added Avenue Road, which it defines to include Queen's Park Crescent East and West** (judgment paras 27, 106). v1 neither highlighted these lanes nor watched their permits.

The City's data shows cycle tracks on Avenue Rd from Bloor St to about Davenport Rd, and on Queen's Park Cres from College St to Bloor St.

**Fixed in v2:** both are in [`src/shared/corridors.json`](../src/shared/corridors.json), highlighted on the rebuilt map, and watched for permits. Today's feed already has a high-impact permit there that v1 never saw: road construction on Queen's Park Cres E, College St to Wellesley St (Tor-RD52026-6471-1). It's in the review list.

### 2. The map missed Bloor St East

The Bloor lanes run 14 km "from the Bloor Viaduct in the east … to Resurrection Road" (judgment para 26). v1 only watched "Bloor St W", so the stretch from Yonge St to the viaduct (Bloor St E) was invisible to the permit scan.

**Fixed in v2:** Bloor St E is in the corridor.

### 3. v1 watched Bloor permits well west of the bike lanes

v1 counted every permit on Bloor St W, including Etobicoke stretches with no bike lane (e.g. at Laurel Ave). The City's data shows the cycle track ending just west of Kipling Ave.

**Fixed in v2:** the corridor stops at longitude −79.5385.

**Decide:** the court says the lanes end at Resurrection Rd; the City's data shows them continuing about 400 m further west, to just past Kipling Ave. v2 follows the City's data, since that's where lanes physically are. Say if you'd rather follow the judgment.

### 4. Permit wording: one real removal, and a near miss in the plan

Of the 58 corridor permits in today's feed, the current rules put exactly one on the map: the real Bloor removal (Tor-RD032026-228, Royal York Rd to Clissold Rd, Oct 13 – Nov 17). Its wording is "Removal of asphalt and **line marking**. New asphalt and **line configuration** works."

The plan had proposed treating "line marking" as weak evidence, which would have pushed this permit off the map. The data showed that "configuration" is the telling word instead.

**Fixed in v2** ([`src/worker/permits.ts`](../src/worker/permits.ts)):

- **On the map:** "line configuration", "lane configuration / reconfiguration / conversion", "bike lane", "cycle track", "bikeway", "bollards", "curb removal".
- **Review list only:** "line marking", "pavement marking", "line painting", and "cycling" / "bicycle" on their own.
- **Not removal:** wording like "No impact to pedestrians, bicycles…" (a real Yonge St permit uses it).

All of these are tested against real records saved from the feed ([`src/worker/fixtures/`](../src/worker/fixtures/)).

### 5. "Removal underway" claimed more than a permit knows

v1 showed any permit whose dates included today as "🚧 Removal underway". A permit only means the City allowed the work for those dates.

**Fixed in v2:** status words now follow the source ([`src/shared/sources.ts`](../src/shared/sources.ts)):

| Source says | Shown as |
|---|---|
| Organizers, within the dates they gave | Removal confirmed underway |
| MTO, within its dates | MTO says work is underway |
| City permit, within its dates | City permit active |
| Any source, before its start date | Scheduled |
| After the end date, or the City dropped the permit | Ended |

Every card lists each source with its dates, a link, and when it was last checked or confirmed.

### 6. Reports stayed up for 36 hours

**Fixed in v2:** `REPORT_HOURS` in [`src/shared/config.ts`](../src/shared/config.ts) is **6 hours**. Unverified reports are always shown, tagged, instead of hidden behind a toggle.

**Decide:** 6 hours is a placeholder. Crews often work a full day, so 8 to 10 might suit better. One number to change.

### 7. Permits without an end date were kept forever

When the City dropped a permit that had no end date, v1 kept it as "ended" forever.

**Fixed in v2:** it's forgotten 60 days after the City dropped it, like permits with end dates.

### 8. MTO data has to be entered by hand

Ontario 511's API needs a key, and it mainly covers provincial highways, not City streets like Bloor. So MTO information stays hand-entered by organizers, in [`content/works/`](../content/works/), with a required link to the notice or report.

**Decide:** if organizers get MTO notices by email, we could add a simple "paste the notice" flow later. Nothing automatic is possible without MTO publishing data for these streets.

### 9. Hand-written claims

| Claim | Status |
|---|---|
| Timeline: Bill 212 passed Nov 2024 | Checked against the judgment (Royal Assent Nov 25, 2024). Now sourced. |
| Timeline: Jul 2025 Superior Court ruling | Checked (it's the judgment itself). Now sourced. |
| **New** timeline entry: Jun 2025 amendment adding Avenue Rd | Added, sourced to the judgment. |
| Timeline: Aug 2026 Court of Appeal; Oct 13 human chain; "Next" | **Not re-checked.** Each is now linked to the news source v1 listed for it (matched by headline). The "Last reviewed Oct 14, 2026" date stays until someone re-reads them. |
| `ACTIVE_WORKS`: Bloor, Clissold Rd to Royal York Rd, MTO, "expected to run into November" | Moved to [`content/works/bloor-clissold-to-royal-york.md`](../content/works/bloor-clissold-to-royal-york.md) with source `mto` and the CBC link. The City permit for the same stretch now ends Nov 17, and the two show side by side. **Decide:** add an `end` date once someone confirms it. |
| Legal help numbers, know-your-rights text | **Not checked.** Still needs the legal clinic review from v1's launch list. |
| Privacy text | Updated: camera references removed. |

## Open items

1. **Your list** of what's wrong on the live site.
2. The **Decide** items above: the Bloor west end, the report window, MTO entry, the Bloor `end` date.
3. Legal clinic review of the rights text and phone numbers (unchanged from v1's launch list).
4. Re-read the three news-sourced timeline entries and update "Last reviewed".
