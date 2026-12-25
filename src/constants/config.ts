// ─────────────────────────────────────────────────────────────
//  Site settings. The Cloudflare Worker (worker/index.js) imports this file too, so keep it free of
//  browser-only code (window, document, import.meta.env).
// ─────────────────────────────────────────────────────────────

export interface ActiveWork {
  street: string
  from: string
  to: string
  title?: string
  /** YYYY-MM-DD */
  start: string
  /** YYYY-MM-DD, or '' while there's no end date. */
  end: string
  details?: string
  source?: string
}

export interface RemovedLane {
  street: string
  from: string
  to: string
  title?: string
  /** When it was removed, as shown on the card, e.g. 'Late October 2026'. */
  when: string
  details?: string
  /** A news article about the removal (https://). */
  source?: string
}

export const CONFIG = {
  SITE_NAME: 'Bike Lane Watch TO',

  // The published address, ending in /. Used for link previews (an absolute og:image URL).
  SITE_URL: 'https://torontobikelanewatch.com/',

  // Live crew reports and removal work on the map, and the "Report crew" button. Off while no
  // removals are underway (Oct 2026: larger removals not expected before spring 2027), so a
  // closed lane for regular City work doesn't look like a removal. Turn on when work resumes.
  SHOW_LIVE: false,

  // Hashtag people put in Bluesky posts to report crews (no "#").
  HASHTAG: 'TOBikeLaneWatch',

  // The site's own Bluesky account, as a DID (it stays the same if the handle changes). Events it makes on
  // atmo.rsvp show on the site by themselves, like the files in src/content/events/ (src/lib/bluesky/events.ts).
  // '' turns that off. Find an account's DID in any of its atmo.rsvp links: atmo.rsvp/p/<DID>/e/…
  EVENTS_ACCOUNT: 'did:plc:iijfgadi4xq546naj7mqwtqr', // torontobikelanewatch.com

  // Trusted sources: Bluesky accounts whose word counts. A report only shows as VERIFIED once one of
  // these accounts reposts it, quote-posts it, or posts it themselves with the hashtag. They're listed
  // by name on the Rights & info tab, so get each account's OK first. Keep this list small.
  TRUSTED_SOURCES: ['cycletoronto.bsky.social', 'thebikinglawyer.bsky.social'],

  // Trusted sources quote-post a report with one of these tags to change its state.
  CLEARED_TAG: 'cleared', // crew has left
  REJECT_TAG: 'notverified', // hide from the unverified list

  LOOKBACK_HOURS: 168, // how far back to read Bluesky (posts can announce future work)
  EXPIRE_HOURS: 36, // hide crew sightings this long after their "When" time
  REFRESH_SECONDS: 120,

  // Optional: email for tips from people without Bluesky. A trusted source re-posts them.
  TIPS_EMAIL: '',

  // Removal work you add by hand. The Worker also finds removal permits in the City's data on its own;
  // an entry here with the same street and cross streets as a City permit merges into it.
  // Entries disappear after `end` (YYYY-MM-DD) if set.
  ACTIVE_WORKS: [
    {
      street: 'Bloor St W', from: 'Clissold Rd', to: 'Royal York Rd',
      title: 'Bloor St W: Clissold Rd to Royal York Rd',
      start: '2026-10-13', end: '2026-10-30', // finished: now in REMOVED_LANES
      details: 'Ministry of Transportation work to remove curbs and lane markings and reopen a car lane each way. Expected to run into November.',
      source: 'https://www.cbc.ca/news/canada/toronto/bike-lane-removal-work-etobicoke-9.7374696',
    },
  ] as ActiveWork[],

  // Bike lanes already taken out, drawn on the map as a grey broken line with a card in the map's list.
  // Shown whether or not SHOW_LIVE is on. Placed by street + cross streets, like ACTIVE_WORKS.
  REMOVED_LANES: [
    {
      street: 'Bloor St W', from: 'Royal York Rd', to: 'Clissold Rd',
      title: 'Bloor St W: Royal York Rd to Clissold Rd',
      when: 'Late October 2026',
      details: 'The province took out the bike lanes on this 1.2 km stretch near Islington Ave: curbs, posts, signs and bus pads came out, and the road was repaved and repainted with a car lane each way.',
      source: 'https://cp24.com/local/toronto/2026/10/30/bloor-west-bike-lane-removal-complete-ontario-transportation-minister-confirms',
    },
  ] as RemovedLane[],

  MAP_CENTER: [43.659, -79.468] as [number, number], // middle of the Bloor corridor
  MAP_ZOOM: 12,
}
