import { expect, test } from '@playwright/test';

const owner = { id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', username: 'privacy_fixture' };
const contactId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const shareId = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const now = new Date().toISOString();
const later = new Date(Date.now() + 3_600_000).toISOString();

test('Hindi persists on mobile and the privacy controls use explicit confirmation', async ({ page }) => {
  let signedIn = true;
  let cleared = false;
  await page.route('**/api/v1/auth/**', route => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('/me')) return route.fulfill({ status: signedIn ? 200 : 401, json: signedIn ? owner : {} });
    if (path.endsWith('/csrf')) return route.fulfill({ json: { headerName: 'X-CSRF-TOKEN', token: 'privacy-fixture' } });
    expect(route.request().headers()['x-csrf-token']).toBe('privacy-fixture');
    if (path.endsWith('/location-history')) cleared = true;
    if (path.endsWith('/delete')) {
      expect(route.request().postDataJSON()).toEqual({ password: 'browser-fixture-password' });
      signedIn = false;
    }
    return route.fulfill({ status: 204 });
  });
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto('/settings');
  await page.getByRole('combobox', { name: 'Language', exact: true }).selectOption('hi');
  await expect(page.getByRole('heading', { name: 'सेटिंग्स और गोपनीयता' })).toBeVisible();
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('lang', 'hi');
  await expect(page.getByRole('heading', { name: 'गोपनीयता नियंत्रण' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await page.getByRole('combobox', { name: 'भाषा', exact: true }).selectOption('en');
  await page.getByRole('button', { name: 'Clear location history', exact: true }).click();
  expect(cleared).toBe(false);
  await page.getByRole('button', { name: 'Clear location history now' }).click();
  await expect(page.getByText('Location history cleared.')).toBeVisible();
  expect(cleared).toBe(true);
  await page.getByRole('button', { name: 'Delete account', exact: true }).click();
  await page.getByLabel('Password', { exact: true }).fill('browser-fixture-password');
  await page.getByRole('button', { name: 'Confirm account deletion' }).click();
  await expect(page.getByText('Your account was deleted.')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Privacy controls' })).toHaveCount(0);
});

test('accepted contact can receive a time-limited check-in and sender can stop sharing', async ({ page }) => {
  let shared = false;
  await page.route('**/api/v1/**', route => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('auth/me')) return route.fulfill({ json: owner });
    if (path.endsWith('auth/csrf')) return route.fulfill({ json: { headerName: 'X-CSRF-TOKEN', token: 'family-fixture' } });
    if (path.endsWith('family/contacts')) return route.fulfill({ json: [{ id: contactId, username: 'contact_fixture', incoming: false, status: 'ACCEPTED', expiresAt: later }] });
    if (route.request().method() === 'POST' && path.endsWith('family/shares')) {
      expect(route.request().postDataJSON()).toEqual({ contactId, kind: 'CHECK_IN', minutes: 30, checkIn: 'OK' });
      shared = true;
      return route.fulfill({ status: 201, json: { id: shareId } });
    }
    if (route.request().method() === 'DELETE') {
      shared = false;
      return route.fulfill({ status: 204 });
    }
    return route.fulfill({ json: shared ? [{ id: shareId, contactId, sent: true, kind: 'CHECK_IN', createdAt: now, expiresAt: later, acknowledgedAt: null }] : [] });
  });
  await page.goto('/safety/contacts');
  await page.getByRole('combobox', { name: 'Trusted contact', exact: true }).selectOption(contactId);
  await page.getByRole('button', { name: 'Confirm sharing' }).click();
  await expect(page.getByText('Shared with your contact.')).toBeVisible();
  await expect(page.getByText(/Check-in · Sent to contact_fixture/)).toBeVisible();
  await page.getByRole('button', { name: 'Stop sharing' }).click();
  await expect(page.getByText('There are no active shares.')).toBeVisible();
});

test('moderators resolve a distinct community queue with a recorded reason', async ({ page }) => {
  let reviewed = false;
  await page.route('**/api/v1/**', route => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('auth/me')) return route.fulfill({ json: owner });
    if (path.endsWith('auth/csrf')) return route.fulfill({ json: { headerName: 'X-CSRF-TOKEN', token: 'moderation-fixture' } });
    if (path.endsWith('community/capabilities')) return route.fulfill({ json: { moderator: true } });
    if (path.endsWith('community/moderation')) return route.fulfill({ json: reviewed ? [] : [{
      id: shareId, category: 'FLOOD', latitude: 27.70543, longitude: 85.30931, observedAt: now,
      description: 'Test only: water across a road.', status: 'PENDING', revision: 1, updatedAt: now, photo: false, flags: 0, possibleDuplicates: 1,
    }] });
    if (path.endsWith('community/moderation/' + shareId)) {
      expect(route.request().postDataJSON()).toEqual({ revision: 1, status: 'VERIFIED', reason: 'Cross-checked the source fixture.' });
      reviewed = true;
      return route.fulfill({ status: 204 });
    }
    return route.fulfill({ json: [] });
  });
  await page.goto('/community');
  await page.getByRole('button', { name: 'Moderation queue' }).click();
  await expect(page.getByText(/1 possible duplicates/)).toBeVisible();
  await page.getByLabel('Reason', { exact: true }).fill('Cross-checked the source fixture.');
  await page.getByRole('button', { name: 'Record decision' }).click();
  await expect(page.getByText('Moderation decision recorded.')).toBeVisible();
  await expect(page.getByText(/There are no reports awaiting review/)).toBeVisible();
});

test('WebGL failure falls back to the existing interactive 2D map', async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
      value: function (this: HTMLCanvasElement, type: string, ...attributes: unknown[]) {
        return type.startsWith('webgl') ? null : Reflect.apply(original, this, [type, ...attributes]);
      },
    });
  });
  await page.route('https://tile.openstreetmap.org/**', route => route.abort());
  await page.goto('/map');
  await page.getByRole('button', { name: '3D Earth' }).click();
  await expect(page.getByText('3D graphics are unavailable. The 2D map is active.')).toBeVisible();
  await expect(page.getByLabel(/Interactive world map/)).toBeVisible();
  await expect(page.getByRole('button', { name: '3D Earth' })).toHaveAttribute('aria-pressed', 'false');
});

test('simulation compares scenarios and exports reproducible input without operational API writes', async ({ page }) => {
  await page.route('https://tile.openstreetmap.org/**', route => route.abort());
  const operationalWrites: string[] = [];
  await page.route('**/api/v1/**', route => {
    if (route.request().method() !== 'GET') operationalWrites.push(route.request().url());
    return route.fulfill({ status: 401, json: {} });
  });
  await page.goto('/insights/simulation');
  const png = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 256;
    const context = canvas.getContext('2d')!;
    context.fillStyle = 'rgb(128,10,0)';
    context.fillRect(0,0,256,256);
    return canvas.toDataURL('image/png').split(',')[1];
  });
  await page.route('https://s3.amazonaws.com/elevation-tiles-prod/terrarium/**', route =>
    route.fulfill({ contentType: 'image/png', body: Buffer.from(png,'base64') }));
  await page.getByLabel('Starting latitude').fill('27.7');
  await page.getByLabel('Starting longitude').fill('85.3');
  await page.getByRole('button', { name: 'Save inputs in this browser' }).click();
  await expect(page.getByText('Scenario inputs saved to this browser.')).toBeVisible();
  await page.getByRole('button', { name: 'Run both scenarios' }).click();
  await expect(page.getByRole('heading', { name: 'Scenario comparison' })).toBeVisible();
  await expect(page.getByText(/Starting terrain elevation 10.00 m/)).toBeVisible();
  await page.getByRole('button', { name: 'Show scenario B' }).click();
  await expect(page.getByText(/Modeled water plane 14.00 m/)).toBeVisible();
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download inputs and results' }).click()]);
  expect(download.suggestedFilename()).toBe('custerra-hypothetical-flood-scenario.json');
  expect(operationalWrites).toEqual([]);
});
