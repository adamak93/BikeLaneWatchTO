// ─────────────────────────────────────────────────────────────
//  Site settings. The site's words live in content/ (see CONTENT.md), not here.
// ─────────────────────────────────────────────────────────────
export const CONFIG = {
  SITE_NAME: 'Bike Lane Watch TO',

  // Your published address, e.g. 'https://bikelanewatch.ca/'. Used for link previews
  // (social sites need an absolute image URL). tools/release.mjs warns if it's empty.
  SITE_URL: '',

  // Live crew reports and removal work on the map, and the "Report crew" button. Off while no
  // removals are underway (Oct 2026: larger removals not expected before spring 2027), so a
  // closed lane for regular City work doesn't look like a removal. Turn on when work resumes.
  SHOW_LIVE: false,

  // Hashtag people put in Bluesky posts to report crews (no "#").
  HASHTAG: 'TOBikeLaneWatch',

  // Trusted sources: Bluesky accounts whose word counts. A report only shows
  // as VERIFIED once one of these accounts reposts it, quote-posts it, or posts
  // it themselves with the hashtag. They're listed by name on the Rights & info tab,
  // so get each account's OK first. Keep this list small.
  TRUSTED_SOURCES: [
    'cycletoronto.bsky.social',
    'thebikinglawyer.bsky.social',
  ],

  // Trusted sources quote-post a report with one of these tags to change its state.
  CLEARED_TAG: 'cleared',       // crew has left
  REJECT_TAG: 'notverified',    // hide from the unverified list

  LOOKBACK_HOURS: 168,      // how far back to read Bluesky (posts can announce future work)
  EXPIRE_HOURS: 36,         // hide crew sightings this long after their "When" time
  REFRESH_SECONDS: 120,

  // Optional: email for tips from people without Bluesky. A trusted source re-posts them.
  TIPS_EMAIL: '',

  // Removal work you add by hand (e.g. from a Ministry of Transportation notice or the news).
  // The Worker also finds removal permits in the City's road-restriction data on its own (see
  // worker/permits.js); an entry here with the same street and cross streets as a City permit
  // merges into it, keeping your details and source link. Drawn as a hazard stripe between the
  // two cross streets — no map rebuild needed. Entries disappear after `end` (YYYY-MM-DD) if set.
  ACTIVE_WORKS: [
    {
      street: 'Bloor St W', from: 'Clissold Rd', to: 'Royal York Rd',
      title: 'Bloor St W: Clissold Rd to Royal York Rd',
      start: '2026-10-13', end: '',
      details: 'Ministry of Transportation work to remove curbs and lane markings and reopen a car lane each way. Expected to run into November.',
      source: 'https://www.cbc.ca/news/canada/toronto/bike-lane-removal-work-etobicoke-9.7374696',
    },
  ],

  MAP_CENTER: [43.6590, -79.4680],   // middle of the Bloor corridor: Etobicoke → Yonge fits on a phone
  MAP_ZOOM: 12,
};
