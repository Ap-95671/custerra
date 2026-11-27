import { expect, test } from '@playwright/test';

test('nearby emergency facilities require an explicit coarse location search and shelters expire', async ({ page, context }) => {
  await context.grantPermissions(['geolocation']);
  await context.setGeolocation({ latitude: 37.12345, longitude: -121.34567, accuracy: 20 });
  await page.clock.install({ time: new Date('2026-11-25T10:00:00Z') });
  await page.route('**/api/v1/auth/**', route => route.fulfill({ status: 401, json: {} }));
  let requested = 0;
  await page.route('**/api/v1/intelligence/emergency/facilities?*', route => {
    requested++;
    const query = new URL(route.request().url()).searchParams;
    expect(query.get('latitudeCell')).toBe('371');
    expect(query.get('longitudeCell')).toBe('-1213');
    expect([...query.keys()].sort()).toEqual(['category', 'latitudeCell', 'longitudeCell']);
    const category = query.get('category');
    const shelter = category === 'SHELTER';
    return route.fulfill({ json: {
      status: 'AVAILABLE', category, radiusKm: 25, retrievedAt: '2026-11-25T10:00:00Z', incomplete: false,
      source: shelter ? 'FEMA · ESF #6 Shelter System' : 'U.S. Geological Survey · The National Map',
      sourceUrl: shelter ? 'https://gis.fema.gov/arcgis/rest/services/NSS/FEMA_NSS/FeatureServer/0'
        : 'https://carto.nationalmap.gov/arcgis/rest/services/structures/MapServer/49',
      facilities: [{ id: 1, name: shelter ? 'Example shelter' : 'Example medical center', address: '100 Test Way',
        distanceKm: 3.7, sourceDate: '2026-11-19T10:00:00Z' }],
    } });
  });

  await page.setViewportSize({ width: 320, height: 730 });
  await page.goto('/safety');
  const search = page.getByRole('button', { name: 'Search nearby facilities' });
  await expect(search).toBeDisabled();
  expect(requested).toBe(0);
  await page.getByRole('button', { name: 'Show my location' }).click();
  await expect(search).toBeEnabled();
  expect(requested).toBe(0);
  await search.click();
  await expect(page.getByText('Example medical center')).toBeVisible();
  await expect(page.getByText(/ability to accept visitors are unconfirmed/)).toBeVisible();
  await expect(page.getByText(/Record loaded by USGS/)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);

  await page.getByLabel('Facility type').selectOption('SHELTER');
  await search.click();
  await expect(page.getByText('Example shelter')).toBeVisible();
  await expect(page.getByText(/FEMA listed these shelters as open when checked/)).toBeVisible();
  await page.clock.fastForward(122000);
  await expect(page.getByText('Example shelter')).toHaveCount(0);
  await expect(page.getByText(/The shelter results are out of date/)).toBeVisible();
  await page.getByRole('button', { name: 'Clear location' }).click();
  await expect(search).toBeDisabled();
  await expect(page.getByText(/The shelter results are out of date/)).toHaveCount(0);
});

test('expanded emergency contact numbers and hazard guidance work offline', async ({ page, context }) => {
  await page.route('**/api/v1/auth/**', route => route.fulfill({ status: 401, json: {} }));
  await page.goto('/safety');
  await page.getByText('More emergency numbers', { exact: true }).click();
  await expect(page.getByRole('link', { name: 'Call 000', exact: true })).toHaveAttribute('href', 'tel:000');
  await expect(page.getByRole('link', { name: 'Call 111', exact: true })).toHaveAttribute('href', 'tel:111');
  await expect(page.getByRole('link', { name: 'Call 999', exact: true })).toHaveAttribute('href', 'tel:999');
  await page.getByRole('button', { name: 'Save emergency reference' }).click();
  await expect(page.getByText('Emergency numbers and guidance are available offline in this browser.')).toBeVisible();
  await page.evaluate(async () => {
    if (navigator.serviceWorker.controller) return;
    await new Promise<void>(resolve => navigator.serviceWorker.addEventListener('controllerchange', () => resolve(), { once: true }));
  });
  await context.setOffline(true);
  await page.reload();
  await page.getByText('More emergency numbers', { exact: true }).click();
  await expect(page.getByRole('heading', { name: 'European Union' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Call 999', exact: true })).toHaveAttribute('href', 'tel:999');
  await expect(page.getByRole('heading', { name: 'Tsunami', exact: true })).toBeVisible();
});
