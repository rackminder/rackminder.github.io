// @ts-check
// Beacon-tag QR links (https://rackminder.com/t/<CODE>[/<MAC>]).
//
// With the app installed, iOS opens RackMinder from the universal link and this site is never hit.
// Without it, GitHub Pages serves 404.html for /t/..., whose script sends iOS/iPadOS to the App Store,
// shows Android a coming-soon message, and sends desktop to /setup/. Every other 404 is unchanged.
// The stores are stubbed with page.route so no real network is used.
const { test, expect } = require('@playwright/test');

const APP_STORE = /^https:\/\/apps\.apple\.com\/app\/id6779006253/;

const UA = {
  iPhone:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1',
  macSafari:
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Safari/605.1.15',
  android:
    'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
};

async function stubStores(page) {
  const stub = (route) =>
    route.fulfill({ status: 200, contentType: 'text/html', body: '<html><body>store stub</body></html>' });
  await page.route('https://apps.apple.com/**', stub);
  await page.route('https://play.google.com/**', stub);
}

test.describe('iPhone', () => {
  test.use({ userAgent: UA.iPhone });

  test('a tag link goes to the App Store', async ({ page }) => {
    await stubStores(page);
    await page.goto('/t/0938NKR/000000', { waitUntil: 'commit' });
    await page.waitForURL(APP_STORE);
    expect(page.url()).toMatch(APP_STORE);
  });
});

test.describe('iPad reporting a Macintosh UA', () => {
  test.use({ userAgent: UA.macSafari });

  test('a touch-capable "Mac" is treated as iPadOS and goes to the App Store', async ({ page }) => {
    await page.addInitScript(() =>
      Object.defineProperty(Navigator.prototype, 'maxTouchPoints', { get: () => 5 })
    );
    await stubStores(page);
    await page.goto('/t/0938NKR', { waitUntil: 'commit' });
    await page.waitForURL(APP_STORE);
    expect(page.url()).toMatch(APP_STORE);
  });

  test('a real Mac (no touch) goes to /setup/, not the App Store', async ({ page }) => {
    await stubStores(page);
    await page.goto('/t/0938NKR', { waitUntil: 'commit' });
    await page.waitForURL(/\/setup\/$/);
    expect(page.url()).toMatch(/\/setup\/$/);
  });
});

test.describe('Android', () => {
  test.use({ userAgent: UA.android });

  test('shows the coming-soon message and stays on the tag URL', async ({ page }) => {
    await stubStores(page);
    await page.goto('/t/0938NKR');
    await expect(page.getByText('RackMinder for Android is coming soon')).toBeVisible();
    await expect(page.getByText('Page Not Found')).toBeHidden();
    expect(new URL(page.url()).pathname).toBe('/t/0938NKR');
  });
});

test.describe('Desktop Chrome (default UA)', () => {
  test('a tag link with a MAC goes to /setup/', async ({ page }) => {
    await stubStores(page);
    await page.goto('/t/0938NKR/01MASW', { waitUntil: 'commit' });
    await page.waitForURL(/\/setup\/$/);
    expect(page.url()).toMatch(/\/setup\/$/);
  });

  test('a plain 404 renders unchanged and stays put', async ({ page }) => {
    await page.goto('/no-such-page/');
    await expect(page.getByText('Page Not Found')).toBeVisible();
    await expect(page.getByText('Opening RackMinder')).toBeHidden();
    expect(new URL(page.url()).pathname).toBe('/no-such-page/');
  });

  test('a /t/ path shorter than 7 characters renders the plain 404', async ({ page }) => {
    await page.goto('/t/abc');
    await expect(page.getByText('Page Not Found')).toBeVisible();
    await expect(page.getByText('Opening RackMinder')).toBeHidden();
    expect(new URL(page.url()).pathname).toBe('/t/abc');
  });
});

test('the AASA names the consumer app for /t/*', async ({ request }) => {
  const res = await request.get('/.well-known/apple-app-site-association');
  expect(res.status()).toBe(200);
  const body = JSON.parse(await res.text());
  expect(body.applinks.details[0].appIDs).toEqual(['5747MG2FNL.com.rackminder.ios']);
  expect(body.applinks.details[0].components).toEqual([{ '/': '/t/*' }]);
});
