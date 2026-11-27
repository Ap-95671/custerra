import { expect, test, type Page } from '@playwright/test';
import { authFixture } from './authFixture';
import { alert, at, locationId, savedArea } from './intelligenceFixture';

async function ask(page: Page, question: string) {
  await page.getByLabel('Your question').fill(question);
  await page.getByRole('button', { name: 'Ask', exact: true }).click();
}

test('the assistant keeps questions on-device and links official warning evidence by area', async ({ page }) => {
  const checked = '2026-11-27T10:00:00Z';
  await page.clock.install({ time: new Date(checked) });
  await page.setViewportSize({ width: 320, height: 730 });
  const reads: string[] = [];
  await page.route('**/api/v1/**', route => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith('/auth/me')) return route.fulfill({ status: 401, json: {} });
    reads.push(url.pathname);
    expect(route.request().method()).toBe('GET');
    expect(url.search).toBe('');
    if (url.pathname.endsWith('/warnings/nws/TX')) return route.fulfill({ json: {
      coverage: 'PARTIAL', retrievedAt: checked, truncated: false, sourceUrl: 'https://www.weather.gov/', warnings: [
        { title: 'Synthetic flood warning', area: 'Test district', severity: 'Severe', authority: 'NWS fixture',
          instruction: 'Synthetic source instructions only.', language: 'en', issuedAt: checked,
          expiresAt: '2026-11-27T10:01:00Z', sourceUrl: 'https://api.weather.gov/alerts/example' },
      ],
    } });
    return route.abort();
  });
  await page.goto('/insights');
  await page.getByRole('link', { name: 'Ask Custerra Intelligence' }).click();
  await ask(page, 'Can you predict a wildfire next month?');
  await expect(page.getByText(/outside the available evidence topics/)).toBeVisible();
  await ask(page, 'How should I prepare for a wildfire?');
  await expect(page.getByRole('heading', { name: 'Wildfire preparedness' })).toBeVisible();
  expect(reads).toEqual([]);
  await ask(page, 'Find official flood alerts for this test question');
  await page.getByLabel('Warning area').selectOption('TX');
  await page.getByRole('button', { name: 'Retrieve evidence' }).click();
  await expect(page.getByText(/1 matching unexpired notices for Texas/)).toBeVisible();
  await page.getByText('Synthetic flood warning', { exact: true }).click();
  await expect(page.getByText('Synthetic source instructions only.')).toBeVisible();
  await expect(page.getByRole('link', { name: 'NWS fixture' })).toHaveAttribute('href', 'https://api.weather.gov/alerts/example');
  await page.clock.fastForward(62000);
  await expect(page.getByText('Synthetic source instructions only.')).toHaveCount(0);
  expect(reads).toEqual(['/api/v1/intelligence/warnings/nws/TX']);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});

test('the assistant filters date windows and hides private travel evidence when the session expires', async ({ page }) => {
  await page.route('**/api/v1/**', route => {
    const auth = authFixture(route);
    if (auth) return auth;
    const url = new URL(route.request().url());
    if (url.pathname.endsWith('/history/events')) {
      expect([...url.searchParams.entries()]).toEqual([['from', '2026-11-01'], ['through', '2026-11-05']]);
      return route.fulfill({ json: { from: '2026-11-01', through: '2026-11-05', retrievedAt: at, sources: [],
        records: [alert, { ...alert, id: 'fire', title: 'Fixture fire', hazardType: 'WILDFIRE' }] } });
    }
    if (url.pathname.endsWith('/journeys')) return route.fulfill({ json: [{
      id: locationId, name: 'Private fixture journey', route: { points: [{ latitude: 0, longitude: 0 }, { latitude: 1, longitude: 1 }],
        corridorKm: 5, days: 7, minMagnitude: 2 }, status: 'ACTIVE', createdAt: at, lastAttemptAt: null, lastCheckedAt: null,
      lastError: null, assessment: null,
    }] });
    if (url.pathname.endsWith('/areas')) return route.fulfill({ json: savedArea });
    return route.abort();
  });
  await page.goto('/insights/assistant');
  await ask(page, 'Show historical floods');
  await page.getByLabel('From (UTC)').fill('2026-11-01');
  await page.getByLabel('Through (UTC)').fill('2026-11-05');
  await page.getByRole('button', { name: 'Retrieve evidence' }).click();
  await expect(page.getByText(/1 matching records/)).toBeVisible();
  await expect(page.getByText('Fixture fire')).toHaveCount(0);
  await ask(page, 'Review my saved journey');
  await page.getByRole('combobox', { name: 'Saved journey', exact: true }).selectOption(locationId);
  await page.getByRole('button', { name: 'Retrieve evidence' }).click();
  await expect(page.getByText(/Private fixture journey has 1 saved route matches/)).toBeVisible();
  await expect(page.getByText(/Overall travel risk is unknown/)).toBeVisible();
  await page.evaluate(() => window.dispatchEvent(new Event('custerra-session-expired')));
  await expect(page.getByText(/Private fixture journey/)).toHaveCount(0);
  await expect(page.getByText(/Sign in to review a saved journey/)).toBeVisible();
});

test('nearby and satellite answers use their declared search window and source evidence', async ({ page }) => {
  const now = '2026-11-27T10:00:00Z';
  let days = '';
  const supplied = { externalId: 'fixture', title: 'Fixture earthquake', source: 'USGS', informationType: 'OBSERVED_EVENT',
    hazardType: 'EARTHQUAKE', severity: 'UNKNOWN', startedAt: now, observedAt: now, latitude: 37.8, longitude: -122.4,
    sourceUrl: 'https://earthquake.usgs.gov/earthquakes/eventpage/fixture', measurements: {} };
  await page.route('**/api/v1/**', route => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith('/auth/me')) return route.fulfill({ status: 401, json: {} });
    if (!url.pathname.endsWith('/hazards/nearby')) return route.abort();
    days = url.searchParams.get('days') ?? '';
    expect(url.searchParams.get('latitude')).toBe('37.8');
    expect(url.searchParams.get('longitude')).toBe('-122.4');
    return route.fulfill({ json: { fetchedAt: now, truncated: false, coverage: 'Test fixture', coverageStatus: 'PARTIAL', sources: [],
      providerStatuses: [{ provider: 'FIRMS', coverageStatus: 'PARTIAL', retrievedAt: now, limitations: [] }],
      items: [
        { distanceKm: 5, event: supplied },
        { distanceKm: 6, event: { ...supplied, hazardType: 'WILDFIRE', informationType: 'THERMAL_ANOMALY', title: 'Fixture heat detection',
          externalId: 'thermal', source: 'FIRMS', sourceUrl: 'https://firms.modaps.eosdis.nasa.gov/' } },
      ],
    } });
  });
  await page.goto('/insights/assistant');
  for (const entry of [
    { question: 'Show current earthquakes', days: '7', heading: 'Recent hazard reports', item: 'Fixture earthquake', omitted: 'Fixture heat detection' },
    { question: 'Show satellite imagery', days: '3', heading: 'Satellite thermal detections', item: 'Fixture heat detection', omitted: 'Fixture earthquake' },
  ]) {
    await ask(page, entry.question);
    await page.getByLabel('Latitude').fill('37.8');
    await page.getByLabel('Longitude').fill('-122.4');
    await page.getByRole('button', { name: 'Retrieve evidence' }).click();
    await expect(page.getByRole('heading', { name: entry.heading })).toBeVisible();
    await expect(page.getByText(entry.item)).toBeVisible();
    await expect(page.getByText(entry.omitted)).toHaveCount(0);
    expect(days).toBe(entry.days);
  }
  await expect(page.getByText(/causes other than wildfire/)).toBeVisible();
  await expect(page.getByRole('link', { name: 'Compare NASA imagery' })).toHaveAttribute('href', '/satellite');
});
