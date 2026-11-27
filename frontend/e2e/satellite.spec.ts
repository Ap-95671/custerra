import { expect, test, type Page } from '@playwright/test';
import { authFixture } from './authFixture';

const fixtureImage = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+PvGAAAAAASUVORK5CYII=', 'base64');

async function fixture(page: Page, unavailableDate?: string) {
  const tiles: string[] = [];
  await page.route('**/api/v1/**', route => {
    const auth = authFixture(route);
    return auth || route.fulfill({ json: [] });
  });
  await page.route('https://tile.openstreetmap.org/**', route => route.fulfill({ contentType: 'image/png', body: fixtureImage }));
  await page.route('https://gibs.earthdata.nasa.gov/**', route => {
    const url = new URL(route.request().url());
    const headers = { 'Access-Control-Allow-Origin': '*' };
    if (url.searchParams.get('REQUEST') === 'DescribeDomains') {
      const period = url.searchParams.get('TIME')!;
      expect(url.search).toContain(`&TIME=${period}`);
      const domain = period.startsWith(unavailableDate ?? 'unused') ? '' : `${period}/P1D`;
      return route.fulfill({ contentType: 'text/xml', headers, body: `<Domains xmlns:ows="http://www.opengis.net/ows/1.1"><DimensionDomain><ows:Identifier>time</ows:Identifier><Domain>${domain}</Domain></DimensionDomain></Domains>` });
    }
    tiles.push(url.pathname);
    return route.fulfill({ contentType: 'image/png', headers, body: fixtureImage });
  });
  return tiles;
}

test('insights opens a responsive NASA comparison with accessible keyboard controls', async ({ page }) => {
  const tiles = await fixture(page);
  await page.setViewportSize({ width: 390, height: 850 });
  await page.goto('/insights');
  await page.getByRole('link', { name: 'Satellite imagery' }).click();
  await expect(page.getByRole('heading', { name: 'Satellite imagery' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Satellite imagery comparison map' })).toBeVisible();
  await expect(page.getByText('Imagery · Tiles loaded')).toHaveCount(2);
  expect(tiles.some(path => path.includes('/2025-06-30/'))).toBe(true);
  expect(tiles.some(path => path.includes('/2025-07-07/'))).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const slider = page.getByRole('slider', { name: 'Comparison slider' });
  const beforePane = page.locator('[class*="leaflet-satellite-before-pane"]');
  const initialClip = await beforePane.evaluate(element => (element as HTMLElement).style.clip);
  await slider.press('Home');
  await expect(slider).toHaveAttribute('aria-valuetext', '0% before, 100% after');
  expect(await beforePane.evaluate(element => (element as HTMLElement).style.clip)).not.toBe(initialClip);
  await slider.press('End');
  await expect(slider).toHaveAttribute('aria-valuetext', '100% before, 0% after');
});

test('applies new dates and an attributed radar layer while preserving an archive gap', async ({ page }) => {
  const tiles = await fixture(page, '2000-04-26');
  await page.goto('/satellite?latitude=30&longitude=-99.1&before=2000-04-26&after=2025-07-07');
  await expect(page.getByText('Imagery · Date unavailable in the NASA archive')).toBeVisible();
  await expect(page.getByText('Imagery · Tiles loaded')).toBeVisible();
  expect(tiles.some(path => path.includes('/2000-04-26/'))).toBe(false);

  await page.getByLabel('Before (UTC)').fill('2025-07-08');
  await page.getByRole('button', { name: 'Apply imagery' }).click();
  await expect(page.locator('form').getByRole('alert')).toContainText('Choose an earlier before date');
  await page.getByLabel('Before (UTC)').fill('2025-07-04');
  await page.getByLabel('Overlay', { exact: true }).selectOption('radar');
  await page.getByRole('button', { name: 'Apply imagery' }).click();
  await expect(page.getByText('Overlay · Tiles loaded')).toHaveCount(2);
  expect(tiles.some(path => path.includes('Dynamic_Surface_Water_Extent-Sentinel-1/default/2025-07-04/GoogleMapsCompatible_Level12/'))).toBe(true);
  await expect(page.getByRole('link', { name: 'NASA color legend' })).toHaveAttribute('href', /OPERA_Dynamic_Surface_Water_Extent_S1_H\.svg$/);
  const opacity = page.getByRole('slider', { name: 'Overlay opacity' });
  await opacity.press('ArrowLeft');
  await expect(opacity).toHaveAttribute('aria-valuetext', '74%');
});

test('wildfire reference remains visible across the imagery divider and has a separate mapping date', async ({ page }) => {
  await fixture(page);
  const now = '2026-11-27T11:00:00Z';
  await page.route('**/api/v1/intelligence/wildfire-perimeters', route => route.fulfill({ json: {
    coverage: 'PARTIAL', retrievedAt: now, sourceUrl: 'https://www.arcgis.com/home/item.html?id=d1c32af3212341869b3c810f1a215824',
    rejected: 0, truncated: false,
    items: [{ latitude: 30, longitude: -99.1,
      incident: { id: 1, name: 'Synthetic reference fire', mappedAt: '2026-11-26T11:00:00Z', sourceUpdatedAt: now, sourceAcres: 300 },
      geometry: { type: 'Polygon', coordinates: [[[-99.15,29.95],[-99.05,29.95],[-99.05,30.05],[-99.15,30.05],[-99.15,29.95]]] },
    }],
  } }));
  await page.goto('/satellite?latitude=30&longitude=-99.1');
  await page.getByRole('button', { name: 'Load wildfire perimeter reference' }).click();
  const outline = page.locator('.leaflet-overlay-pane .satellite-wildfire');
  await expect(outline).toBeVisible();
  await page.getByRole('slider', { name: 'Comparison slider' }).press('Home');
  await expect(outline).toBeVisible();
  await page.getByText('View incident mapping dates', { exact: true }).click();
  await expect(page.getByText(/Synthetic reference fire · Mapped .*source updated/)).toBeVisible();
  await page.getByRole('button', { name: 'Hide wildfire perimeter reference' }).click();
  await expect(outline).toHaveCount(0);
});
