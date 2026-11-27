import { expect, test } from '@playwright/test';

test('emergency help is public, fits mobile and survives offline without a session', async ({ page, context }) => {
  await page.route('**/api/v1/auth/**', route => route.fulfill({ status: 401, json: {} }));
  await page.setViewportSize({ width: 320, height: 730 });
  await page.goto('/map');
  await page.getByRole('link', { name: 'Emergency', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Emergency help' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Call 112' })).toHaveAttribute('href', 'tel:112');
  await expect(page.getByRole('link', { name: 'Call 911' })).toHaveAttribute('href', 'tel:911');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await page.getByRole('button', { name: 'Save emergency reference' }).click();
  await expect(page.getByText('Emergency numbers and guidance are available offline in this browser.')).toBeVisible();
  await page.evaluate(async () => {
    if (navigator.serviceWorker.controller) return;
    await new Promise<void>(resolve => navigator.serviceWorker.addEventListener('controllerchange', () => resolve(), { once: true }));
  });
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Emergency reference' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Call 112' })).toHaveAttribute('href', 'tel:112');
  await expect(page.getByRole('link', { name: 'Call 911' })).toHaveAttribute('href', 'tel:911');
  await expect(page.getByRole('heading', { name: 'Flood', exact: true })).toBeVisible();
});

test('coordinates stay on screen until cleared and emergency instructions expire', async ({ page, context }) => {
  await context.grantPermissions(['geolocation']);
  await context.setGeolocation({ latitude: 37.12, longitude: -121.34, accuracy: 20 });
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'share', { value: async ({ text }: { text: string }) => {
      document.body.dataset.sharedCheckIn = text;
    } });
  });
  await page.clock.install({ time: new Date('2026-11-25T10:00:00Z') });
  await page.route('**/api/v1/auth/**', route => route.fulfill({ status: 401, json: {} }));
  await page.route('**/api/v1/intelligence/warnings/california', route => {
    expect(new URL(route.request().url()).search).toBe('');
    return route.fulfill({ json: { coverage: 'PARTIAL', retrievedAt: '2026-11-25T10:00:00Z', truncated: false, sourceUrl: 'https://www.weather.gov/', warnings: [
      { title: 'Synthetic flood warning', area: 'Fixture area', severity: 'Severe', authority: 'NWS fixture office', instruction: 'Synthetic instructions only.', language: 'en-US',
        issuedAt: '2026-11-25T09:00:00Z', expiresAt: '2026-11-25T10:01:00Z', sourceUrl: 'https://api.weather.gov/alerts/fixture' },
    ] } });
  });
  await page.goto('/safety');
  await expect(page.getByText(/37\.12000/)).toHaveCount(0);
  await page.getByRole('button', { name: 'Show my location' }).click();
  await expect(page.getByText(/37\.12000, -121\.34000/)).toBeVisible();
  await page.getByRole('button', { name: 'Share a check-in' }).click();
  await expect(page.locator('body')).toHaveAttribute('data-shared-check-in', /^I’m checking in\.[^.]+\.$/);
  await page.getByRole('checkbox', { name: 'Include my displayed coordinates' }).check();
  await page.getByRole('button', { name: 'Share a check-in' }).click();
  await expect(page.locator('body')).toHaveAttribute('data-shared-check-in', /37\.12000, -121\.34000/);
  await page.getByRole('button', { name: 'Clear location' }).click();
  await expect(page.getByText(/37\.12000/)).toHaveCount(0);
  await page.getByRole('button', { name: 'Load California alerts' }).click();
  await page.getByText('Synthetic flood warning · Severe', { exact: true }).click();
  await expect(page.getByText('Synthetic instructions only.')).toBeVisible();
  await page.clock.fastForward(62000);
  await expect(page.getByText('Synthetic instructions only.')).toHaveCount(0);
  await expect(page.getByText(/No active California alerts in this response/)).toBeVisible();
  await page.clock.fastForward(62000);
  await expect(page.getByText(/This bulletin is out of date/)).toBeVisible();
});
