/* Posts shaped like real Bluesky API responses, for the tests. */
import { TAG } from '../config.ts';
import type { BskyEmbed, BskyFacet, BskyPost } from '../shared/types.ts';

const enc = new TextEncoder();

/** A facet (tag or link) over `sub` in `text`, with byte offsets as Bluesky gives them. */
function facet(
  text: string,
  sub: string,
  feature: { $type: string; tag?: string; uri?: string },
): BskyFacet & { index: object } {
  const i = enc.encode(text.slice(0, text.indexOf(sub))).length;
  return { index: { byteStart: i, byteEnd: i + enc.encode(sub).length }, features: [feature] };
}

let n = 0;

/**
 * A post with the hashtag tagged as Bluesky's composer would. `links`: [text as shown, full URL]
 * pairs (the composer shortens long links in the text; the facet keeps the full one).
 */
export function post(
  text: string,
  { links = [], embed, handle = 'reporter.bsky.social', did = 'did:plc:reporter', createdAt = '2026-10-14T11:35:00.000Z', uri }: { links?: [string, string][]; embed?: BskyEmbed; handle?: string; did?: string; createdAt?: string; uri?: string } = {},
): BskyPost {
  // Bluesky's composer tags every hashtag in the text.
  const facets: BskyFacet[] = [...text.matchAll(/#(\w+)/g)].map(([sub, tag]) => facet(text, sub, { $type: 'app.bsky.richtext.facet#tag', tag }));
  for (const [shown, full] of links) facets.push(facet(text, shown, { $type: 'app.bsky.richtext.facet#link', uri: full }));
  return {
    uri: uri ?? `at://${did}/app.bsky.feed.post/3abc${n++}`,
    author: { did, handle, labels: [] },
    record: { text, createdAt, facets },
    embed,
    indexedAt: createdAt,
  };
} // prettier-ignore

/** The embed a quote-post carries, quoting `quoted`. */
export const quoting = (quoted: BskyPost): BskyEmbed => ({
  $type: 'app.bsky.embed.record#view',
  record: {
    $type: 'app.bsky.embed.record#viewRecord',
    uri: quoted.uri,
    author: quoted.author,
    value: quoted.record,
  },
});

export const reportText = `🚧 Crew removing lane #${TAG}\nWhere: Bloor St W & Islington Ave\nHeading: East\nWhen: 2026-10-14 07:30\nGPS: 43.64468,-79.52345\nyoutube.com/watch?v=dQw4w9...`;

/** A report as the site's form writes it, with a photo and a shortened YouTube link. */
export const reportPost = () =>
  post(reportText, {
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
