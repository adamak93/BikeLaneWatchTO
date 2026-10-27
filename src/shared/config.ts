// Site settings. Hand-entered removal work lives in content/works/, not here.

export const config = {
  SITE_NAME: 'Bike Lane Watch TO',

  // Your published address, e.g. 'https://bikelanewatch.ca/'. Used for link previews (social sites
  // need an absolute image URL). Empty means link previews use a relative image path.
  SITE_URL: '',

  // Hashtag people put in Bluesky posts to report crews (no "#").
  HASHTAG: 'TOBikeLaneWatch',

  // Trusted sources: Bluesky accounts whose word counts. A report only shows as confirmed once one
  // of these accounts reposts it, quote-posts it, or posts it themselves with the hashtag. They're
  // listed by name on the Rights & info tab, so get each account's OK first. Keep this list small.
  TRUSTED_SOURCES: ['cycletoronto.bsky.social', 'thebikinglawyer.bsky.social'],

  // Trusted sources quote-post a report with one of these tags to change its state.
  CLEARED_TAG: 'cleared', // crew has left
  REJECT_TAG: 'notverified', // hide the report entirely

  // How far back to read Bluesky (posts can announce future work).
  LOOKBACK_HOURS: 168,

  // How long a crew report stays up after its "When" time. Crews move within a day, so this is
  // short. PLACEHOLDER: the exact number is decided in the accuracy audit (docs/accuracy-audit.md).
  REPORT_HOURS: 6,

  REFRESH_SECONDS: 120,

  // Optional: email for tips from people without Bluesky. A trusted source re-posts them.
  TIPS_EMAIL: '',

  // Middle of the Bloor corridor: Etobicoke → Yonge fits on a phone.
  MAP_CENTER: [43.659, -79.468] as [number, number],
  MAP_ZOOM: 12,
};

export type SiteConfig = typeof config;
