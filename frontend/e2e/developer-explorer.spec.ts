import { expect, test } from '@playwright/test';
import { authFixture } from './authFixture';

test('API explorer submits a same-origin scoped request and clears key input', async ({page}) => {
  await page.route('**/api/v1/**', route => {
    const auth = authFixture(route);
    if (auth) return auth;
    const url = new URL(route.request().url());
    if (url.pathname.endsWith('/developer/clients')) return route.fulfill({json:[]});
    if (url.pathname.endsWith('/developer/usage')) return route.fulfill({json:{
      organizationId:'11111111-1111-4111-8111-111111111111', plan:'Fixture', dailyLimit:100, minuteLimit:10, requestsToday:0,
    }});
    if (url.pathname.endsWith('/b2b/risk/route')) {
      expect(url.origin).toBe(new URL(page.url()).origin);
      expect(url.search).toBe('');
      expect(route.request().headers().authorization).toBe('Bearer fixture-token-only');
      expect(route.request().headers()['x-csrf-token']).toBeUndefined();
      expect(route.request().postDataJSON().points).toHaveLength(2);
      return route.fulfill({json:{apiVersion:'v1', coverageStatus:'PARTIAL'}});
    }
    return route.abort();
  });
  await page.goto('/developer');
  await page.getByText('Send a scoped test request',{exact:true}).click();
  await page.getByLabel('API operation').selectOption('route');
  await page.getByLabel('API key for this request').fill('fixture-token-only');
  await page.getByRole('button',{name:'Send API request'}).click();
  await expect(page.getByRole('heading',{name:'HTTP 200'})).toBeVisible();
  await expect(page.getByRole('region',{name:'API response'})).toContainText('PARTIAL');
  await expect(page.getByLabel('API key for this request')).toHaveValue('');
  await expect(page.getByText('fixture-token-only',{exact:true})).toHaveCount(0);
});
