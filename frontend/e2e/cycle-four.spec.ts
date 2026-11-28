import { expect, test } from '@playwright/test';

const tenant = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const account = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const keyId = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
const time = '2026-11-27T10:00:00Z';

test('organization credentials show one-time keys and shared usage only in the selected workspace', async ({ page }) => {
  const key = 'cst_' + 'a'.repeat(43);
  const organization = { id: tenant, name: 'Field research team', role: 'OWNER' };
  let created = false;
  await page.route('**/api/v1/**', async route => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path.endsWith('/auth/me')) return route.fulfill({ json: { id: account, username: 'team_owner' } });
    if (path.endsWith('/auth/csrf')) return route.fulfill({ json: { headerName: 'X-CSRF-TOKEN', token: 'tester' } });
    if (path.endsWith('/organizations')) return route.fulfill({ json: [organization] });
    if (path.endsWith('/organizations/invitations')) return route.fulfill({ json: [] });
    if (path.endsWith('/organizations/' + tenant)) return route.fulfill({ json: { organization, members: [], assets: [], invitations: [] } });
    if (path.endsWith(`/organizations/${tenant}/developer/usage`)) return route.fulfill({ json: { organizationId: tenant,
      plan: 'DEVELOPMENT', dailyLimit: 100, minuteLimit: 20, requestsToday: 7 } });
    if (path.endsWith(`/organizations/${tenant}/developer/clients`)) {
      if (request.method() === 'POST') {
        expect(request.headers()['x-csrf-token']).toBe('tester');
        expect(request.postDataJSON()).toEqual({ name: 'Field integration', scopes: ['nearby'] });
        created = true;
        return route.fulfill({ status: 201, json: { id: keyId, apiKey: key, expiresAt: time } });
      }
      return route.fulfill({ json: created ? [{ id: keyId, name: 'Field integration', suffix: 'aaaaaaaa', createdAt: time,
        expiresAt: time, revokedAt: null, lastUsedAt: null, scopes: ['nearby'] }] : [] });
    }
    return route.fulfill({ status: 404, json: {} });
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/organizations');
  await page.getByRole('combobox', { name: 'Organization', exact: true }).selectOption(tenant);
  await page.getByText('Organization API keys', { exact: true }).click();
  await expect(page.getByRole('progressbar', { name: 'Daily API usage' })).toHaveAttribute('value', '7');
  await page.getByLabel('Key name', { exact: true }).fill('Field integration');
  await page.getByRole('button', { name: 'Create key', exact: true }).click();
  await expect(page.getByText(key, { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  await expect(page.getByText(key, { exact: true })).toHaveCount(0);
  await expect(page.getByRole('cell', { name: /Field integration/ })).toBeVisible();
});

test('selects Bhutan and reports masked WorldPop cells', async ({ page }) => {
  const thimphu = { type: 'Polygon', coordinates: [[[89.605,27.437],[89.673,27.437],[89.673,27.523],[89.605,27.523],[89.605,27.437]]] };
  const dataset = { id: 'worldpop-btn-2020', geography: 'Bhutan', populationYear: 2020, source: 'WorldPop',
    productUrl: 'https://hub.worldpop.org/geodata/summary?id=49940', licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
    version: 'WP00685', sourceSha256: 'fixture', sourceResolutionArcSeconds: 3, gridResolutionArcSeconds: 30, alpha: false, extent: { west: 88, south: 26, east: 92, north: 29 } };
  await page.route('**/api/v1/**', route => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith('/auth/csrf')) return route.fulfill({ json: { headerName: 'X-CSRF-TOKEN', token: 'tester' } });
    if (url.pathname.endsWith('/population/datasets')) return route.fulfill({ json: [{ ...dataset, id: 'worldpop-npl-2020', geography: 'Nepal' }, dataset] });
    if (url.pathname.endsWith('/population/compare')) {
      expect(route.request().postDataJSON()).toEqual({ footprint: thimphu, datasets: [dataset.id] });
      return route.fulfill({ json: { aggregation: 'PER_DATASET', reports: [{ method: 'population-fractional-area-v1',
        classification: 'POTENTIAL_EXPOSURE', dataset, estimatedPeople: 14309.46, mappedCells: 38,
        missingCells: 61, mappedAreaKm2: 28, maskedAreaKm2: 39, outsideRasterKm2: 0,
        mappedAreaFraction: 0.42, extendsBeyondGrid: false, coverage: 'PARTIAL' }] } });
    }
    return route.fulfill({ status: 401, json: {} });
  });
  await page.goto('/insights/exposure');
  await page.getByRole('combobox', { name: 'Population dataset' }).selectOption(dataset.id);
  await page.getByLabel('GeoJSON geometry').fill(JSON.stringify(thimphu));
  await page.getByRole('button', { name: 'Calculate potential exposure' }).click();
  await expect(page.getByRole('heading', { name: /Bhutan · WP00685/ })).toBeVisible();
  await expect(page.getByText('39 km²')).toBeVisible();
  await expect(page.getByText('42%')).toBeVisible();
});
