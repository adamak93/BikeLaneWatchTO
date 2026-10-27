// The feature checklist (docs/rewrite-plan.md), in a real browser at phone and desktop sizes.
// Runs against ?demo, so it doesn't depend on Bluesky or the City's data.
import { expect, test, type Page } from '@playwright/test';

const isPhone = (page: Page) => (page.viewportSize()?.width ?? 0) < 900;
const card = (page: Page, id: string) => page.locator(`#reports-list article[data-id="${id}"]`);

test.beforeEach(async ({ page }) => {
  // Fail on any console error except the Worker's 503 before its timers have run.
  page.on('console', (m) => {
    if (m.type() === 'error' && !m.text().includes('503'))
      throw new Error(`Console error: ${m.text()}`);
  });
});

test('demo mode is marked as sample data', async ({ page }) => {
  await page.goto('/?demo');
  await expect(page.getByRole('alert')).toContainText('SAMPLE DATA');
});

test('the summary counts work and reports with honest words', async ({ page }) => {
  await page.goto('/?demo');
  await expect(page.getByTestId('summary')).toHaveText(
    '🚧 2 removals underway · 2 confirmed · 1 unverified',
  );
});

test('unverified reports are listed with a tag, not hidden', async ({ page }) => {
  await page.goto('/?demo');
  const r = card(page, 'demo-3');
  await expect(r).toContainText('Unverified report');
  await expect(r).toContainText('Unverified · posted by @demo.bsky.social');
});

test('every stretch of work says where it comes from', async ({ page }) => {
  await page.goto('/?demo');
  const merged = card(page, 'permit-DEMO-1');
  await expect(merged).toContainText('MTO says work is underway');
  await expect(merged.getByRole('list', { name: 'Sources' })).toContainText(
    'Ministry of Transportation',
  );
  await expect(merged.getByRole('list', { name: 'Sources' })).toContainText(
    'City of Toronto permit',
  );
  await expect(card(page, 'permit-DEMO-2')).toContainText('Scheduled');
  await expect(card(page, 'permit-DEMO-3')).toContainText('Ended');
});

test('tabs and deep links', async ({ page }) => {
  await page.goto('/?demo');
  await page.getByRole('link', { name: 'Rights & info' }).click();
  await expect(page).toHaveURL(/#info$/);
  await expect(page.getByRole('heading', { name: 'Know your rights' })).toBeVisible();

  await page.goto('/?demo#info/involved');
  await expect(page.getByRole('heading', { name: 'Get involved' })).toBeInViewport();

  await page.goto('/?demo#cam/8052'); // old camera links open the map
  await expect(page.locator('#panel-map')).toBeVisible();
});

test('a shared #map/<id> link highlights that report once data loads', async ({ page }) => {
  await page.goto('/?demo#map/demo-1');
  await expect(card(page, 'demo-1')).toHaveClass(/focused/);
});

test('the report form writes the Bluesky post', async ({ page }) => {
  await page.goto('/?demo');
  if (isPhone(page)) await page.getByRole('button', { name: '＋ Report crew' }).click();
  else await page.getByRole('button', { name: '＋ Report a crew' }).click();
  const dialog = page.getByRole('dialog', { name: 'Report a crew' });
  await expect(dialog).toBeVisible();
  await dialog.getByLabel('Where?').fill('Bloor St W & Spadina Ave');
  await dialog.getByLabel('Heading').fill('West');
  const preview = dialog.getByLabel('Post preview');
  await expect(preview).toHaveValue(
    /^🚧 Crew removing lane #TOBikeLaneWatch\nWhere: Bloor St W & Spadina Ave\nHeading: West\nWhen: \d{4}-\d\d-\d\d \d\d:\d\d$/,
  );
  await dialog.getByRole('button', { name: 'Close' }).click();
  await expect(dialog).toBeHidden();
});

test('phones: the list pulls up, and the report button steps aside', async ({ page }) => {
  test.skip(!isPhone(page), 'phone layout only');
  await page.goto('/?demo');
  const fab = page.getByRole('button', { name: '＋ Report crew' });
  await expect(fab).toBeVisible();
  await page.getByRole('button', { name: /removals underway/ }).click();
  await expect(page.getByRole('button', { name: /removals underway/ })).toHaveAttribute(
    'aria-expanded',
    'true',
  );
  await expect(fab).toHaveCSS('opacity', '0');
});

test('desktop: tabs sit in the header and the list is a sidebar with a legend', async ({
  page,
}) => {
  test.skip(isPhone(page), 'desktop layout only');
  await page.goto('/?demo');
  const tabs = page.getByRole('navigation', { name: 'Sections' });
  expect((await tabs.boundingBox())!.y).toBeLessThan(80);
  await expect(
    page.locator('#panel-map').getByText('City permit active', { exact: true }),
  ).toBeVisible(); // legend
});

test('the production build has its security policy and draws the map', async ({ page }) => {
  await page.goto('/?demo');
  await expect(page.locator('meta[http-equiv="Content-Security-Policy"]')).toHaveCount(1);
  await expect(page.locator('.vm-roads path').first()).toBeAttached();
  await expect(page.locator('.vm-line').first()).toBeAttached(); // removal work
});

test('the Worker answers /api/status', async ({ request }) => {
  const res = await request.get('/api/status');
  expect([200, 503]).toContain(res.status());
  expect(await res.json()).toMatchObject({ v: 2 });
});
