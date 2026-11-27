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
