import { expect, test } from '@playwright/test';

test('the browser launch manifest points to working offline fallbacks after explicit preparation', async ({ page, context, request }) => {
  await page.route('**/api/v1/auth/**', route => route.fulfill({ status: 401, json: {} }));
  await page.goto('/map');
  const manifestLink = page.locator('link[rel="manifest"]');
  await expect(manifestLink).toHaveAttribute('href', '/manifest.webmanifest');
  await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveAttribute('href', '/brand/apple-touch-icon.png');

  const response = await request.get('/manifest.webmanifest');
  expect(response.ok()).toBe(true);
  const manifest = await response.json();
  expect(manifest).toMatchObject({ name: 'Custerra', start_url: '/map', scope: '/', display: 'standalone' });
  expect(manifest.shortcuts.map((shortcut: { url: string }) => shortcut.url)).toEqual(['/safety', '/offline.html']);
  const cdp = await context.newCDPSession(page);
  const parsed = await cdp.send('Page.getAppManifest');
  expect(parsed.errors).toEqual([]);
  for (const size of [192, 512]) {
    const icon = manifest.icons.find((entry: { sizes: string }) => entry.sizes === `${size}x${size}`);
    expect(icon).toBeDefined();
    const image = await request.get(icon.src);
    expect(image.headers()['content-type']).toContain('image/png');
    const bytes = await image.body();
    expect(bytes.readUInt32BE(16)).toBe(size);
    expect(bytes.readUInt32BE(20)).toBe(size);
  }

  await page.goto('/safety');
  await page.getByRole('button', { name: 'Save emergency reference' }).click();
  await expect(page.getByText('Emergency numbers and guidance are available offline in this browser.')).toBeVisible();
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
  await context.setOffline(true);
  await page.goto(manifest.start_url);
  await expect(page.getByRole('heading', { name: 'Offline journey copies' })).toBeVisible();
  await page.goto(manifest.shortcuts[0].url);
  await expect(page.getByRole('heading', { name: 'Emergency reference' })).toBeVisible();
});
