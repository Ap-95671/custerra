import { expect, test } from '@playwright/test';

test('public warning widget renders recent source links and requests no account data', async ({page}) => {
  const apiReads: string[] = [];
  await page.route('**/api/v1/**', route => {
    const path = new URL(route.request().url()).pathname;
    apiReads.push(path);
    expect(path).toBe('/api/v1/intelligence/warnings/nws/MD');
    expect(route.request().headers().authorization).toBeUndefined();
    expect(route.request().headers().cookie).toBeUndefined();
    const warning = { title:'Fixture active alert', area:'Fixture region', sourceUrl:'https://api.weather.gov/alerts/active', issuedAt:new Date().toISOString() };
    return route.fulfill({json:{ coverage:'PARTIAL', retrievedAt:new Date().toISOString(), warnings:[
      {...warning, expiresAt:new Date(Date.now()+900_000).toISOString()},
      {...warning, title:'Fixture expired alert',expiresAt:new Date(Date.now()-1000).toISOString()},
    ]}});
  });
  const response = await page.goto('/hazard-widget.html?view=warnings&area=MD&theme=light');
  expect(response?.headers()['content-security-policy']).toContain("frame-ancestors 'self' https:");
  await expect(page.getByRole('link', {name:'Fixture active alert'})).toHaveAttribute('href','https://api.weather.gov/alerts/active');
  await expect(page.getByText('Fixture expired alert')).toHaveCount(0);
  expect(apiReads).toEqual(['/api/v1/intelligence/warnings/nws/MD']);
  await page.getByRole('button',{name:'Refresh'}).click();
  await expect(page.getByRole('link', {name:'Fixture active alert'})).toBeVisible();
  expect(apiReads).toHaveLength(2);
});

test('earthquake widget restricts reads to USGS and rejects unconfigured coordinates', async ({page}) => {
  let requests = 0;
  await page.route('**/api/v1/**', route => {
    requests++;
    const url = new URL(route.request().url());
    expect(url.pathname).toBe('/api/v1/hazards/nearby');
    expect(url.searchParams.get('provider')).toBe('USGS');
    return route.fulfill({json:{coverageStatus:'COMPLETE', fetchedAt:new Date().toISOString(), items:[{
      distanceKm:2.5, event:{title:'Fixture earthquake report',startedAt:new Date().toISOString(), sourceUrl:'https://earthquake.usgs.gov/fixture'},
    }]}});
  });
  await page.goto('/hazard-widget.html?view=earthquakes&latitude=35&longitude=140');
  await expect(page.getByRole('link', {name:'Fixture earthquake report'})).toBeVisible();
  await page.goto('/hazard-widget.html?view=earthquakes&latitude=95&longitude=140');
  await expect(page.getByRole('status')).toContainText('valid earthquake search coordinates');
  expect(requests).toBe(1);
});

test('an offline public widget never falls back to the private journey reader', async ({page,context}) => {
  await page.goto('/offline.html');
  await page.evaluate(async () => {
    await navigator.serviceWorker.register('/journey-sw.js');
    await navigator.serviceWorker.ready;
  });
  const widget = await context.newPage();
  await context.setOffline(true);
  await expect(widget.goto('/hazard-widget.html?view=warnings&area=MD')).rejects.toThrow();
  await expect(widget.getByRole('heading',{name:'Offline journey copies'})).toHaveCount(0);
});

test('map widget operates on public earthquake locations and can focus a report', async ({page}) => {
  await page.route('**/api/v1/**', route => {
    expect(route.request().headers().cookie).toBeUndefined();
    expect(route.request().url()).toContain('/hazards/nearby?');
    return route.fulfill({ json: { coverageStatus: 'PARTIAL', fetchedAt: new Date().toISOString(), items: [
      { distanceKm: 2, event: { title: 'Map fixture earthquake', startedAt: new Date().toISOString(),
        latitude: 35.01, longitude: 139.99, sourceUrl: 'https://earthquake.usgs.gov/earthquakes/eventpage/fixture' } },
    ] } });
  });
  await page.goto('/hazard-widget.html?view=map&latitude=35&longitude=140');
  await expect(page.getByRole('region', { name: 'Earthquake location map' })).toBeVisible();
  await page.getByRole('button', { name: 'Show on map: Map fixture earthquake' }).click();
  await expect(page.getByText('Map fixture earthquake · 2.0 km from the search point')).toBeVisible();
  await page.getByRole('button', { name: 'Zoom in' }).click();
  await page.getByRole('button', { name: 'Reset map' }).click();
  await expect(page.locator('#map-selection')).toHaveText('');
});
