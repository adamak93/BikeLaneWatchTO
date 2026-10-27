// Test fixtures shaped like real Bluesky API responses. Only imported by tests.
import { config } from '../config.ts';
import type { BskyEmbed, BskyPost } from '../core.ts';

export const TAG = config.HASHTAG;
const enc = new TextEncoder();

function facet(text: string, sub: string, feature: { $type: string; tag?: string; uri?: string }) {
  const i = enc.encode(text.slice(0, text.indexOf(sub))).length;
  return { index: { byteStart: i, byteEnd: i + enc.encode(sub).length }, features: [feature] };
}

export function post(
  text: string,
  {
    links = [],
    embed,
    uri = 'at://did:plc:test123/app.bsky.feed.post/3abc',
    createdAt = '2026-10-14T11:35:00.000Z',
    author = { did: 'did:plc:test123', handle: 'reporter.bsky.social' },
  }: {
    links?: [shown: string, full: string][];
    embed?: BskyEmbed;
    uri?: string;
    createdAt?: string;
    author?: { did: string; handle: string };
  } = {},
): BskyPost {
  // Like Bluesky's composer: one tag facet per hashtag in the text.
  const facets = [...text.matchAll(/#(\w+)/g)].map(([whole, tag]) =>
    facet(text, whole, { $type: 'app.bsky.richtext.facet#tag', tag }),
  );
  for (const [shown, full] of links) {
    facets.push(facet(text, shown, { $type: 'app.bsky.richtext.facet#link', uri: full }));
  }
  return {
    uri,
    cid: 'x',
    author: { ...author, labels: [] },
    record: { $type: 'app.bsky.feed.post', text, createdAt, facets },
    embed,
    indexedAt: createdAt,
  };
}

// Bluesky's composer shortens long links in the visible text; the full URL lives in the facet.
export const reportText = `🚧 Crew removing lane #${TAG}\nWhere: Bloor St W & Islington Ave\nHeading: East\nWhen: 2026-10-14 07:30\nGPS: 43.64468,-79.52345\nyoutube.com/watch?v=dQw4w9...`;

export const reportPost = post(reportText, {
  links: [['youtube.com/watch?v=dQw4w9...', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ']],
  embed: {
    $type: 'app.bsky.embed.images#view',
    images: [
      {
        thumb: 'https://cdn.bsky.app/img/feed_thumbnail/plain/x/y',
        fullsize: 'https://cdn.bsky.app/img/feed_fullsize/plain/x/y',
        alt: 'Trucks on Bloor',
      },
    ],
  },
});

export const livePost = post(
  `🔴 LIVE at a bike lane removal #${TAG}\nLive: youtube.com/live/dQw4w9WgXcQ\nWhere: Bloor St W & Royal York Rd`,
  { links: [['youtube.com/live/dQw4w9WgXcQ', 'https://www.youtube.com/live/dQw4w9WgXcQ?si=abc']] },
);

export const twitchPost = post(`🔴 LIVE #${TAG}\nLive: twitch.tv/somestreamer`, {
  links: [['twitch.tv/somestreamer', 'https://www.twitch.tv/somestreamer']],
});
