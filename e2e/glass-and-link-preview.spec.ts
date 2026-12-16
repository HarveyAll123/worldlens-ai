import { expect, test } from '@playwright/test';
import { openApp } from './helpers';

// The panels' frosted glass (styles.css .glass, .glass-chrome). Chromium reads only the standard
// backdrop-filter, which the production build's CSS minifier once dropped: there the panels had
// no blur in Chrome, Edge or Brave. The dev server does not minify, so that case is caught by
// styles.test.ts, and here when the suite runs against a build (vite preview).
const SCREENS = [
  {
    name: 'desktop',
    viewport: { width: 1440, height: 900 },
    mobile: false,
    panel: 'context-panel',
  },
  { name: 'phone', viewport: { width: 390, height: 844 }, mobile: true, panel: 'bottom-sheet' },
] as const;

for (const { name, viewport, mobile, panel } of SCREENS) {
  test(`glass panels blur the globe behind them (${name})`, async ({ browser }) => {
    const context = await browser.newContext({ viewport, hasTouch: mobile, isMobile: mobile });
    const page = await context.newPage();
    await openApp(page);
    for (const { testId, glass } of [
      { testId: panel, glass: 'glass' },
      { testId: 'temporal-navigator', glass: 'glass-chrome' },
    ]) {
      const element = page.getByTestId(testId);
      await expect(element).toHaveClass(new RegExp(`(^|\\s)${glass}(\\s|$)`));
      const filter = await element.evaluate((el) => getComputedStyle(el).backdropFilter);
      expect(filter, testId).toMatch(/blur\(\d+px\)/);
    }
    await context.close();
  });
}

test('link previews: absolute Open Graph addresses and a 1200 × 630 image', async ({
  page,
  request,
}) => {
  await page.goto('/');
  const meta = (key: string) =>
    page.evaluate(
      (k) =>
        document.querySelector(`meta[property="${k}"], meta[name="${k}"]`)?.getAttribute('content'),
      key,
    );
  // LinkedIn needs absolute addresses: the build writes the site's in (vite.config.ts).
  const site = await meta('og:url');
  expect(site).toMatch(/^https?:\/\/[^/%]+\/$/);
  expect(await meta('og:image')).toBe(`${site}og-image.png`);
  expect(await meta('twitter:image')).toBe(`${site}og-image.png`);
  expect(await meta('twitter:card')).toBe('summary_large_image');
  expect(await meta('og:title')).toBeTruthy();
  expect(await meta('og:description')).toBeTruthy();
  // The image itself, from this server: as big as the tags say, and small enough for WhatsApp.
  const image = await request.get('/og-image.png');
  expect(image.status()).toBe(200);
  expect(image.headers()['content-type']).toBe('image/png');
  const png = await image.body();
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([
    Number(await meta('og:image:width')),
    Number(await meta('og:image:height')),
  ]);
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630]);
  expect(png.length).toBeLessThan(300_000);
});
