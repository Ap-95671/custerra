import { expect, test } from '@playwright/test';
import { authFixture } from './authFixture';

test('historical sources keep coverage, filters, comparison and satellite date links distinct', async ({page}) => {
  const at = '2024-01-04T23:59:59Z';
  const base = {
    title: 'Fixture California fire', id: 'fixture-fire', source: 'EONET', hazardType: 'WILDFIRE', informationType: 'CURATED_EVENT',
    description: 'Fixture record with one known position.', severity: 'UNKNOWN', urgency: 'UNKNOWN', certainty: 'UNKNOWN',
    language: 'en', authority: 'NASA EONET', messageType: 'Report', status: 'REPORTED_OPEN', issuedAt: at, effectiveAt: at, expiresAt: null,
    updatedAt: at, retrievedAt: at, areaDescription: 'California', sourceUrl: 'https://eonet.gsfc.nasa.gov/api/v3/events/fire',
    geometry: { type: 'Point', coordinates: [-120, 38] }, track: [{ at, latitude: 38, longitude: -120 }], references: [], sourceLinks: [], attributes: {},
  };
  await page.route('**/api/v1/**', route => {
    const auth = authFixture(route);
    if (auth) return auth;
    const url = new URL(route.request().url());
    if (url.pathname.endsWith('/history/events')) {
      expect(url.searchParams.get('from')).toBe('2024-01-01');
      expect(url.searchParams.get('through')).toBe('2024-01-04');
      return route.fulfill({ json: {
        from:'2024-01-01', through:'2024-01-04', retrievedAt:at, sources:[
          { name:'EONET',coverage:'PARTIAL',detail:'Up to 200 records.',retrievedAt:at },
          { name:'NWS',coverage:'OUTSIDE_WINDOW',detail:'NWS retains roughly the past seven days.',retrievedAt:null },
        ], records:[base,{ ...base,id:'fixture-flood', title:'Fixture Maryland flood', areaDescription:'Maryland', hazardType:'FLOOD' }],
      } });
    }
    return route.abort();
  });
  await page.route('https://tile.openstreetmap.org/**', route => route.abort());
  await page.goto('/history');
  await page.getByRole('link', {name:'Browse disaster history'}).click();
  await page.getByLabel('From (UTC)').fill('2024-01-01');
  await page.getByLabel('Through (UTC)').fill('2024-01-04');
  await page.getByRole('button', {name:'Retrieve historical reports'}).click();
  await expect(page.getByText(/NWS retains roughly the past seven days/)).toBeVisible();
  await page.getByLabel('Area or place name').fill('California');
  await expect(page.getByRole('heading', {name:'1 matching source records'})).toBeVisible();
  await page.getByRole('button', {name:'Fixture California fire'}).click();
  await expect(page.getByRole('link', {name:'Compare satellite dates'})).toHaveAttribute('href', /after=2024-01-04.*latitude=38.*longitude=-120/);
  await page.getByRole('button', {name:'Add to comparison'}).click();
  await page.getByLabel('Area or place name').fill('Maryland');
  await page.getByRole('button', {name:'Fixture Maryland flood'}).click();
  await page.getByRole('button', {name:'Add to comparison'}).click();
  const pair = page.getByRole('region', {name:'Historical report comparison'});
  await expect(pair.getByRole('heading', {name:'Fixture California fire'})).toBeVisible();
  await expect(pair.getByRole('heading', {name:'Fixture Maryland flood'})).toBeVisible();
});

test('emergency warnings load another U.S. state and report disabled India coverage', async ({page}) => {
  await page.route('**/api/v1/auth/**', route => authFixture(route) || route.abort());
  await page.route('**/api/v1/intelligence/warnings/**', route => {
    const india = route.request().url().endsWith('/india');
    expect(india || route.request().url().endsWith('/nws/MD')).toBeTruthy();
    return route.fulfill({json:{
      coverage:india?'UNAVAILABLE':'PARTIAL', retrievedAt:india?null:new Date().toISOString(),
      sourceUrl:india?'https://sachet.ndma.gov.in/':'https://weather.gov/', truncated:false, warnings:[],
    }});
  });
  await page.goto('/safety');
  await page.getByLabel('Warning area').selectOption('MD');
  await page.getByRole('button', {name:'Load Maryland alerts'}).click();
  await expect(page.getByText('No active alerts in this response.',{exact:false})).toBeVisible();
  await page.getByLabel('Warning area').selectOption('INDIA');
  await page.getByRole('button', {name:'Load India alerts'}).click();
  await expect(page.getByText(/India.*are unavailable here/)).toBeVisible();
});

test('source inspection makes cascade uncertainty and provenance explicit', async ({page}) => {
  const { baseFixture, alert, at } = await import('./intelligenceFixture');
  await baseFixture(page);
  await page.route('**/api/v1/intelligence/cascades', route => {
    expect(route.request().postDataJSON()).toEqual({ source:'NWS', id:alert.id });
    return route.fulfill({json:{assessedAt:at, mechanisms:[{
      title:'Heavy rain and flooding', mechanism:'Fixture evidence describes a physical process.',
      reference:'https://www.weather.gov/', assessment:'OVERLAPPING_REPORTS',
      related:[{ title:'Fixture later source report', source:'NWS', issuedAt:at, url:'https://api.weather.gov/alerts/later' }],
    }]}});
  });
  await page.goto('/insights');
  await page.getByRole('button',{name:'Load available feeds'}).click();
  await page.getByRole('button',{name:alert.title}).click();
  await page.getByText('Secondary hazard context',{exact:true}).click();
  await page.getByRole('button',{name:'Check secondary hazards'}).click();
  await expect(page.getByText('Causation is unverified.',{exact:false})).toBeVisible();
  await expect(page.getByRole('link',{name:'Fixture later source report'})).toHaveAttribute('href','https://api.weather.gov/alerts/later');
});
