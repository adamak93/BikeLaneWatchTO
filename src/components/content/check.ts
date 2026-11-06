/* Extra rules for each layout, on top of the parser's own. Run by the tests (src/components/content/content.test.ts)
 * over every real content file, so a mistake fails `npm run check` with the file and the fix.
 */
import { BOX } from '../../shared/core.ts';
import { hasLatLng, streetsOf, toDate } from './events.ts';
import type { Layout } from './files.ts';
import type { Section } from './parse.ts';

// prettier-ignore
export function checkLayout(s: Section, layout: Layout): string[] {
  const problems: string[] = [];
  const need = (k: string, test: (v: string) => unknown, msg: string) => {
    if (!test(s.meta[k] || '')) problems.push(`${s.file}: ${msg}`);
  };
  if (layout === 'hero' && !s.title) problems.push(`${s.file}: the landing page's top needs a "title:"`);
  if (layout === 'photo') {
    const MEDIA = /^\/media\/[a-z0-9-]+\.(jpe?g|png|webp|avif)$/;
    need('image', (v) => MEDIA.test(v), '"image" must be a file in public/media/, like /media/cyclists-on-bloor.jpg (lowercase words joined by dashes)');
    if (s.meta.imageSmall)
      need('imageSmall', (v) => MEDIA.test(v), '"imageSmall" must be a file in public/media/, like /media/cyclists-on-bloor-1024.jpg');
    need('alt', (v) => v.trim().length >= 15, '"alt" must describe the photo for people who can\'t see it, in a sentence (what\'s happening, who\'s there)');
    need('alt', (v) => !/^(image|photo|picture|graphic) of\b/i.test(v.trim()), '"alt" shouldn\'t start with "Photo of" or "Image of": screen readers already say it\'s an image');
  }
  if (layout === 'event') {
    if (!s.title || !s.id) problems.push(`${s.file}: an event needs a "title:" and an "id:"`);
    for (const k of ['starts', 'ends'])
      need(k, (v) => toDate(v), `"${k}" must be a Toronto date and time like 2026-10-30 18:00`);
    if (s.meta.ride) need('ride', (v) => toDate(v), '"ride" must be a Toronto date and time like 2026-10-30 18:30');
    const starts = toDate(s.meta.starts);
    const ends = toDate(s.meta.ends);
    if (starts && ends && ends <= starts) problems.push(`${s.file}: "ends" must be after "starts"`);
    need('place', Boolean, '"place" (where to meet, as people should read it) is missing from the top of the file');
    if (hasLatLng(s.meta)) {
      need('lat', (v) => Number(v) > BOX.s && Number(v) < BOX.n, '"lat" must be the meeting spot\'s latitude in Toronto, like 43.66877');
      need('lng', (v) => Number(v) > BOX.w && Number(v) < BOX.e, '"lng" must be the meeting spot\'s longitude in Toronto, like -79.40591');
    } else {
      need('at', streetsOf, '"at" (where the map pin goes) must be an intersection, like "Walmer Rd & Lowther Ave". For a spot that isn\'t at one, use lat and lng instead');
    }
    if (s.meta.link) need('link', (v) => /^https:\/\/\S+$/.test(v), '"link" must start with https://');
  }
  if (layout === 'emergency') {
    need('eyebrow', Boolean, '"eyebrow" (the line above the number) is missing from the top of the file');
    need('number', Boolean, '"number" (the phone number as shown) is missing from the top of the file');
    need('phone', (v) => /^tel:\+?[\d-]+$/.test(v), '"phone" must be a tel: link, like tel:+18002650451');
  }
  return problems;
}
