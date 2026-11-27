import { expect, test } from '@playwright/test';
import { authFixture } from './authFixture';

test('climate profiles fetch only after submission and distinguish missing estimates from zero', async ({ page }) => {
  let requests = 0;
  await page.route('**/api/v1/auth/**', route => authFixture(route) || route.fulfill({ status: 404 }));
  await page.route('**/api/v1/intelligence/climate?*', route => {
    requests++;
    const query = new URL(route.request().url()).searchParams;
    expect(Number(query.get('latitude'))).toBe(28.50);
    expect(Number(query.get('longitude'))).toBe(77.25);
    return route.fulfill({ json: {
      referenceStart: '1991-01-01', referenceEnd: '2020-12-31',
      years: Array.from({ length: 30 }, (_, index) => ({ year: 1991 + index, meanTemperatureC: index === 0 ? null : 21, precipitationMm: 765 })),
      monthlyNormals: Array.from({ length: 12 }, (_, index) => ({ month: index + 1, normalTemperatureC: index === 0 ? null : 23, normalPrecipitationMm: 0 })),
      temperatureChangePerDecadeC: null, precipitationChangePerDecadeMm: 0, missingTemperatureDays: 1, missingPrecipitationDays: 0,
      gridLatitude: 28.5, gridLongitude: 77.25, resolutionDegrees: 0.25, retrievedAt: '2026-11-27T00:00:00Z', source: 'Open-Meteo / ECMWF ERA5 reanalysis',
      sourceUrl: 'https://open-meteo.com/en/docs/historical-weather-api',
    } });
  });
  await page.setViewportSize({ width: 390, height: 780 });
  await page.goto('/insights');
  await page.getByRole('link', { name: 'Climate profile' }).click();
  await expect(page.getByRole('heading', { name: 'Climate profile' })).toBeVisible();
  expect(requests).toBe(0);
  await page.getByLabel('Latitude', { exact: true }).fill('28.50');
  await page.getByLabel('Longitude', { exact: true }).fill('77.25');
  await page.getByRole('button', { name: 'Load climate profile' }).click();
  await expect(page.getByRole('heading', { name: '1991–2020 climate profile' })).toBeVisible();
  const january = page.getByRole('region', { name: 'Monthly climate normals table' }).getByRole('row').filter({ hasText: 'January' });
  await expect(january).toContainText('Unavailable');
  await expect(january).toContainText('0 mm');
  await page.getByText('Annual readings and fitted changes').click();
  await expect(page.getByRole('region', { name: 'Annual climate profile table' }).getByRole('row')).toHaveCount(31);
  expect(requests).toBe(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
