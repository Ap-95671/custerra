import { expect, test } from '@playwright/test';

const tenant = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const account = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const endpoint = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const delivery = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const contact = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
const notice = 'ffffffff-ffff-4fff-8fff-ffffffffffff';
const timestamp = '2026-11-27T10:00:00Z';
const secret = 'b'.repeat(43);
const organization = { id: tenant, name: 'Field research team', role: 'OWNER' };
const auth = { id: account, username: 'team_owner' };
const csrf = { headerName: 'X-CSRF-TOKEN', token: 'fixture-token' };
const prefix = `/api/v1/organizations/${tenant}`;

test('webhook workspace registers, verifies, tests and revokes a destination', async ({ page }) => {
  let state = 'NEW';
  const options = { id: endpoint, destination: 'https://hooks.example.org/events',
    subscriptions: ['ASSET_UPDATED'], keyVersion: 1 };
  await page.route('**/api/v1/**', async route => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('/auth/me')) return route.fulfill({ json: auth });
    if (path.endsWith('/auth/csrf')) return route.fulfill({ json: csrf });
    if (path.endsWith('/organizations')) return route.fulfill({ json: [organization] });
    if (path.endsWith('/organizations/invitations')) return route.fulfill({ json: [] });
    if (path === prefix) return route.fulfill({ json: { organization, members: [], assets: [], invitations: [] } });
    const base = `${prefix}/developer/webhooks`;
    if (path === base && route.request().method() === 'POST') {
      expect(route.request().postDataJSON()).toEqual({ destination: options.destination, subscriptions: ['ASSET_UPDATED'] });
      state = 'PENDING';
      return route.fulfill({ status: 201, json: { endpoint: { ...options, state }, secret,
        challenge: { path: '/.well-known/custerra-webhook/' + endpoint, token: 'challenge fixture', expiresAt: timestamp } } });
    }
    if (path === base) return route.fulfill({ json: { enabled: true, endpoints: state === 'NEW' ? [] : [{ ...options, state }] } });
    if (path === `${base}/${endpoint}/verify`) {
      state = 'VERIFIED';
      return route.fulfill({ json: { verified: true, status: state } });
    }
    if (path === `${base}/${endpoint}/test`) {
      expect(route.request().postDataJSON().requestId).toMatch(/^[\da-f-]{36}$/);
      return route.fulfill({ status: 202, json: { id: delivery } });
    }
    if (path === `${base}/${endpoint}/deliveries`) return route.fulfill({ json: [{
      id: delivery, eventType: 'TEST', state: 'DELIVERED', attempts: 1, replays: 0, createdAt: timestamp, availableAt: timestamp,
    }] });
    if (path === `${base}/${endpoint}/deliveries/${delivery}/attempts`) return route.fulfill({ json: [{
      attempt: 1, startedAt: timestamp, result: 'DELIVERED', httpStatus: 204,
    }] });
    if (path === `${base}/${endpoint}` && route.request().method() === 'DELETE') {
      state = 'REVOKED';
      return route.fulfill({ status: 204 });
    }
    return route.fulfill({ status: 404, json: {} });
  });
  await page.goto('/organizations');
  await page.getByRole('combobox', { name: 'Organization', exact: true }).selectOption(tenant);
  await page.getByText('Organization webhooks', { exact: true }).click();
  await page.getByLabel('HTTPS destination').fill(options.destination);
  await page.getByRole('button', { name: 'Register webhook' }).click();
  await expect(page.getByText(secret, { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  await expect(page.getByText(secret, { exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Verify ownership' }).click();
  await page.getByRole('button', { name: 'Queue test event' }).click();
  await page.getByRole('button', { name: 'View attempts' }).click();
  await expect(page.getByText(/HTTP 204/)).toBeVisible();
  await page.getByRole('button', { name: 'Revoke destination' }).click();
  await page.getByRole('button', { name: 'Confirm revocation' }).click();
  await expect(page.getByRole('button', { name: 'Queue test event' })).toHaveCount(0);
});

for (const size of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) {
  test(`Hindi trusted contact inbox respects acknowledgement at ${size.width}px`, async ({ page }) => {
    let acknowledgement: string | null = null;
    await page.setViewportSize(size);
    await page.addInitScript(() => localStorage.setItem('custerra.language','hi'));
    await page.route('**/api/v1/**', async route => {
      const path = new URL(route.request().url()).pathname;
      if (path.endsWith('/auth/me')) return route.fulfill({ json: auth });
      if (path.endsWith('/auth/csrf')) return route.fulfill({ json: csrf });
      if (path.endsWith('/family/contacts')) return route.fulfill({ json: [{
        id: contact, username: 'field_contact', incoming: true, status: 'ACCEPTED', expiresAt: timestamp,
      }] });
      if (path.endsWith('/family/shares')) return route.fulfill({ json: [] });
      if (path.endsWith('/family/automatic')) return route.fulfill({ json: {
        preferences: [{ contactId: contact, receive: true, push: false }], grants: [], inbox: [{
          id: notice, contactId: contact, createdAt: timestamp, acknowledgedAt: acknowledgement,
          hazard: 'FLOOD', title: 'Official source title unchanged', source: 'NWS', sourceUrl: 'https://www.weather.gov/',
        }],
      } });
      if (path.endsWith(`/family/automatic/inbox/${notice}/acknowledge`)) {
        expect(route.request().headers()['x-csrf-token']).toBe(csrf.token);
        acknowledgement = timestamp;
        return route.fulfill({ status: 204 });
      }
      return route.fulfill({ status: 404, json: {} });
    });
    await page.goto('/safety/contacts');
    await expect(page.locator('html')).toHaveAttribute('lang','hi');
    await expect(page.getByRole('heading', { name: 'विश्वसनीय संपर्कों के लिए स्वचालित सूचनाएँ' })).toBeVisible();
    await expect(page.getByText('Official source title unchanged')).toBeVisible();
    await page.getByRole('button', { name: 'सूचना मिलने की पुष्टि करें' }).click();
    await expect(page.getByText(/प्राप्ति की पुष्टि की गई/)).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(size.width);
  });
}

test('sandbox credentials and request history stay in the selected environment', async ({ page }) => {
  const sandboxKey = 'cst_sbx_' + 'a'.repeat(43);
  await page.route('**/api/v1/**', async route => {
    const request = route.request();
    const { pathname, searchParams } = new URL(request.url());
    if (pathname.endsWith('/auth/me')) return route.fulfill({ json: auth });
    if (pathname.endsWith('/auth/csrf')) return route.fulfill({ json: csrf });
    if (pathname.endsWith('/organizations')) return route.fulfill({ json: [organization] });
    if (pathname.endsWith('/organizations/invitations')) return route.fulfill({ json: [] });
    if (pathname === prefix) return route.fulfill({ json: { organization, members: [], assets: [], invitations: [] } });
    const sandbox = searchParams.get('environment') === 'SANDBOX';
    if (pathname.endsWith('/developer/usage')) return route.fulfill({ json: {
      organizationId: tenant, plan: sandbox ? 'SANDBOX' : 'DEVELOPMENT', dailyLimit: sandbox ? 500 : 100,
      minuteLimit: sandbox ? 60 : 20, requestsToday: sandbox ? 2 : 0,
    } });
    if (pathname.endsWith('/developer/clients')) {
      if (request.method() === 'POST') {
        expect(sandbox).toBeTruthy();
        return route.fulfill({ status: 201, json: { id: endpoint, apiKey: sandboxKey, expiresAt: timestamp } });
      }
      return route.fulfill({ json: [] });
    }
    if (pathname.endsWith('/developer/history')) {
      expect(sandbox).toBeTruthy();
      return route.fulfill({ json: [{ id: delivery, admittedAt: timestamp, operation: 'nearby',
        status: 200, durationMs: 5, keySuffix: 'aaaaaaaa' }] });
    }
    return route.fulfill({ status: 404, json: {} });
  });
  await page.goto('/organizations');
  await page.getByRole('combobox', { name: 'Organization', exact: true }).selectOption(tenant);
  await page.getByText('Organization API keys', { exact: true }).click();
  await expect(page.getByRole('progressbar', { name: 'Daily API usage' })).toHaveAttribute('max','100');
  await page.getByLabel('Credential environment').selectOption('sandbox');
  await expect(page.getByRole('progressbar', { name: 'Daily API usage' })).toHaveAttribute('max','500');
  await page.getByLabel('Key name', { exact: true }).fill('Integration test');
  await page.getByRole('button', { name: 'Create key', exact: true }).click();
  await expect(page.getByText(sandboxKey,{ exact:true })).toBeVisible();
  await page.getByRole('button', { name:'Done',exact:true }).click();
  await page.getByRole('button', { name:'Load recent requests' }).click();
  await expect(page.getByText(/Nearby hazards.*200.*5 ms/)).toBeVisible();
  await page.getByLabel('Credential environment').selectOption('live');
  await expect(page.getByText(/Nearby hazards.*200.*5 ms/)).toHaveCount(0);
});

test('organization reports save a schedule and export provider-backed coverage', async ({ page }) => {
  let cadences = 0;
  let generated = false;
  await page.route('**/api/v1/**', async route => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path.endsWith('/auth/me')) return route.fulfill({ json: auth });
    if (path.endsWith('/auth/csrf')) return route.fulfill({ json: csrf });
    if (path.endsWith('/organizations')) return route.fulfill({ json: [organization] });
    if (path.endsWith('/organizations/invitations')) return route.fulfill({ json: [] });
    if (path === prefix) return route.fulfill({ json: { organization, members: [], assets: [], invitations: [] } });
    if (path.endsWith('/asset-reports/schedule')) {
      expect(request.postDataJSON()).toEqual({ cadenceHours:6, hazardTypes:['FLOOD'] });
      cadences = 6;
      return route.fulfill({ status: 204 });
    }
    if (path.endsWith('/asset-reports')) {
      if (request.method() === 'POST') {
        generated = true;
        return route.fulfill({ status: 202, json: { id:delivery } });
      }
      return route.fulfill({ json: {
        schedule: { cadenceHours:cadences, hazardTypes:cadences ? ['FLOOD'] : [], nextRunAt:cadences ? timestamp : null },
        reports:generated ? [{ id:delivery, status:'READY', trigger:'ON_DEMAND', receivedAt:timestamp, finishedAt:timestamp }] : [],
      } });
    }
    if (path.endsWith('/asset-reports/'+delivery)) return route.fulfill({ json: {
      version:1, id:delivery, assessedAt:timestamp, hazardTypes:['FLOOD'],
      sources:[{ source:'NWS', coverage:'PARTIAL', retrievedAt:timestamp, limitations:['Source coverage is partial.'] }],
      assets:[{ assetId:endpoint, name:'Authorized site', radiusKm:25, coverage:'PARTIAL', matchedRecords:1,
        examples:[{ title:'Original source title', hazard:'FLOOD', source:'NWS', sourceUrl:'https://www.weather.gov/',
          evidenceType:'OFFICIAL_WARNING', state:'ACTIVE', updatedAt:timestamp }] }],
    } });
    return route.fulfill({ status:404, json:{} });
  });
  await page.goto('/organizations');
  await page.getByRole('combobox', { name:'Organization',exact:true }).selectOption(tenant);
  await page.getByText('Scheduled asset reports',{ exact:true }).click();
  await page.getByLabel('Frequency').selectOption('6');
  await page.getByRole('checkbox',{ name:'Flood',exact:true }).check();
  await page.getByRole('button',{ name:'Save report settings' }).click();
  await expect(page.getByText(/Next scheduled run/)).toBeVisible();
  await page.getByRole('button',{ name:'Generate asset report' }).click();
  await page.getByRole('button',{ name:'Open asset report' }).click();
  await expect(page.getByText('Source coverage is partial.')).toBeVisible();
  await expect(page.getByRole('link',{ name:'Original source title' })).toBeVisible();
  const exportFile = page.waitForEvent('download');
  await page.getByRole('button',{ name:'Download asset report JSON' }).click();
  expect((await exportFile).suggestedFilename()).toBe(`custerra-asset-report-${delivery}.json`);
});
