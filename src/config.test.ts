/* Mistakes in src/config.ts that would break the site or mislead visitors. */
import { expect, it } from 'vitest';
import { CONFIG } from './config.ts';
import { BOX } from './shared/core.ts';

it('HASHTAG is letters and numbers only, without "#"', () => {
  expect(CONFIG.HASHTAG).toMatch(/^[A-Za-z0-9_]+$/);
});

it('every trusted source looks like a Bluesky handle', () => {
  for (const h of CONFIG.TRUSTED_SOURCES)
    expect(h, `"${h}"`).toMatch(/^@?[a-z0-9-]+(\.[a-z0-9-]+)+$/i);
});

it('TIPS_EMAIL and SITE_URL are well formed when set', () => {
  if (CONFIG.TIPS_EMAIL) expect(CONFIG.TIPS_EMAIL).toMatch(/^[^@\s]+@[^@\s]+\.[^@\s]+$/);
  if (CONFIG.SITE_URL)
    expect(CONFIG.SITE_URL, 'SITE_URL must start with https:// and end with /').toMatch(
      /^https:\/\/.+\/$/,
    );
});

it('the map starts in Toronto', () => {
  const [lat, lng] = CONFIG.MAP_CENTER;
  expect(lat > BOX.s && lat < BOX.n && lng > BOX.w && lng < BOX.e).toBe(true);
});

it('every hand-entered work has a source link', () => {
  for (const w of CONFIG.ACTIVE_WORKS)
    expect(w.source, `${w.street}: ${w.from} → ${w.to}`).toMatch(/^https:\/\//);
});
