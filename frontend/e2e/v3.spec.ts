import { test, expect, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { authFixture } from './authFixture';
const date='2026-11-01T12:00:00Z';
const source={id:'USGS',attribution:'U.S. Geological Survey',documentationUrl:'https://earthquake.usgs.gov/fdsnws/event/1/',licensingUrl:'https://www.usgs.gov/',refreshPolicy:'Synthetic development fixture'};
const event={externalId:'v3-fixture',source:'USGS',title:'Development fixture — earthquake observation',hazardType:'EARTHQUAKE',informationType:'OBSERVED_EVENT',latitude:32.25,longitude:77.2,sourceUrl:'https://earthquake.usgs.gov/',startedAt:date,severity:'UNKNOWN',confidence:'UNKNOWN',measurements:{magnitude:4.2,depthKm:12}};
const nearby={fetchedAt:date,truncated:false,coverage:'Synthetic fixture; no live provider was queried.',sources:[source],coverageStatus:'PARTIAL',providerStatuses:[{provider:'USGS',coverageStatus:'COMPLETE',retrievedAt:date,limitations:[]},{provider:'FIRMS',coverageStatus:'UNAVAILABLE',retrievedAt:null,limitations:['NOT_CONFIGURED']}],items:[{event,distanceKm:5}]};
const risk={modelVersion:'fixture-experimental',assessedAt:date,overallRisk:'UNKNOWN',score:null,confidence:'UNKNOWN',explanation:'Available evidence does not establish all-hazard risk.',safetyNotice:'Development fixture.',sourceResultsTruncated:false,dataSources:[source],hazards:[{hazardType:'EARTHQUAKE',scope:'RECENT_EARTHQUAKE_ACTIVITY',modelVersion:'fixture',riskLevel:'MODERATE',score:34,confidence:'LOW',explanation:'Synthetic activity indicator, not a prediction.',limitations:[],factors:[]}]};
const id='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
async function fixture(page:Page) {
  await page.route('https://tile.openstreetmap.org/**',route=>route.abort());
  await page.route('**/api/v1/**',route=>{
    const auth=authFixture(route);if(auth)return auth;
    const path=new URL(route.request().url()).pathname;
    if(path.endsWith('/hazards/nearby'))return route.fulfill({json:nearby});
    if(path.includes('/risk/'))return route.fulfill({json:risk});
    if(path.includes('/weather/'))return route.fulfill({status:502,json:{}});
    if(path.endsWith('/intelligence/nearby'))return route.fulfill({json:{retrievedAt:date,coverageStatus:'UNAVAILABLE',items:[],sources:[{source:'NWS',retrievedAt:null,coverageStatus:'UNAVAILABLE',limitations:['Synthetic unavailable-source fixture']}],correlations:[],limitations:[]}});
    if(path.endsWith('/locations/configuration'))return route.fulfill({json:{schedulerEnabled:false}});
    if(path.endsWith('/monitoring'))return route.fulfill({json:{schedulerEnabled:false,intervalMs:300000}});
    if(path.endsWith('/preferences'))return route.fulfill({json:{enabled:true,pushEnabled:false,hazardTypes:['EARTHQUAKE'],minimumSeverity:'UNKNOWN',includeUnknown:true}});
    if(path.endsWith('/push'))return route.fulfill({json:{configured:false,dispatcherEnabled:false,publicKey:null}});
    if(path.endsWith('/developer/usage'))return route.fulfill({json:{organizationId:id,plan:'DEVELOPMENT',dailyLimit:100,minuteLimit:20,requestsToday:3}});
    return route.fulfill({json:[]});
  });
}
test('public workflow chapters support keyboard and launch a real operational route',async({page})=>{
  await fixture(page);let providers=0;page.on('request',r=>{if(r.url().includes('/hazards/')||r.url().includes('/risk/'))providers++;});
  await page.goto('/');await page.getByRole('tab',{name:'Hazard map'}).focus();await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('tab',{name:'Source timeline'})).toHaveAttribute('aria-selected','true');
  await page.getByRole('tab',{name:'Route planning'}).click();await expect(page.getByRole('link',{name:'Plan a route',exact:true})).toHaveAttribute('href','/routes');
  await page.getByRole('tab',{name:'Saved journeys'}).click();
  await expect(page.getByRole('img',{name:/An active journey in Custerra/})).toBeVisible();
  await page.keyboard.press('End');
  await expect(page.getByRole('tab',{name:'Earthquake history'})).toHaveAttribute('aria-selected','true');
  expect(providers).toBe(0);await page.getByRole('link',{name:'Open app',exact:true}).click();await expect(page).toHaveURL(/\/map$/);
});
test('in-memory explorer evidence, layer selection and camera survive client navigation without refetch',async({page})=>{
  await fixture(page);let providers=0;page.on('request',r=>{if(/\/(hazards|risk|weather)\//.test(r.url()))providers++;});
  await page.goto('/map');await page.getByRole('button',{name:'Manali',exact:true}).click();await page.getByRole('button',{name:event.title}).click();
  const queryRadius = page.locator('.map-canvas path[stroke="#b2c8ba"]');
  await expect(queryRadius).toHaveCount(1);
  await page.getByLabel('Satellite thermal detections',{exact:true}).uncheck();
  expect(providers).toBe(3);await page.getByRole('link',{name:'Routes',exact:true}).click();await page.getByRole('link',{name:'Map',exact:true}).click();
  await expect(page.getByRole('button',{name:event.title})).toBeVisible();await expect(page.getByLabel('Satellite thermal detections',{exact:true})).not.toBeChecked();expect(providers).toBe(3);
  await expect(queryRadius).toHaveCount(1);
  await expect(page.getByRole('tabpanel',{name:'Selection'})).toContainText(event.title);
});
test('mobile rail is keyboard-hidden while closed and Escape dismisses navigation',async({page})=>{
  await page.setViewportSize({width:360,height:760});await fixture(page);await page.goto('/map');
  await expect(page.getByRole('navigation',{name:'Explore Custerra'})).toHaveCount(0);
  await page.getByRole('button',{name:'Open navigation'}).click();await expect(page.getByRole('link',{name:'Journeys',exact:true})).toBeVisible();
  await page.keyboard.press('Escape');await expect(page.getByRole('navigation',{name:'Explore Custerra'})).toHaveCount(0);
  await expect(page.getByRole('button',{name:'Open navigation'})).toBeFocused();
  await page.goto('/');
  const publicMenu = page.getByLabel('Public menu');
  await publicMenu.click();
  await expect(page.getByRole('navigation', { name: 'Mobile public navigation' }).getByRole('link', { name: 'Sign in' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(publicMenu).toBeFocused();
  await expect(page.getByRole('navigation', { name: 'Mobile public navigation' })).toHaveCount(0);
});
test('desktop evidence inspection releases map space and restores keyboard focus',async({page})=>{
  await fixture(page);
  await page.setViewportSize({width:1440,height:900});
  await page.goto('/map');
  const map=page.locator('.map-canvas');
  await expect(map).toBeVisible();
  const initial=await map.evaluate(element=>element.clientWidth);
  await page.getByRole('button',{name:'Hide evidence panel'}).click();
  await expect(page.getByRole('button',{name:'Show evidence panel'})).toBeFocused();
  await expect.poll(()=>map.evaluate(element=>element.clientWidth)).toBeGreaterThan(initial);
  await page.getByRole('button',{name:'Show evidence panel'}).press('Enter');
  await expect(page.getByRole('button',{name:'Hide evidence panel'})).toBeFocused();
  await expect.poll(()=>map.evaluate(element=>element.clientWidth)).toBe(initial);
});
test('developer key flow uses existing scopes/CSRF, one-time reveal and confirmed revocation',async({page})=>{
  await fixture(page);let active=false;const writes:string[]=[];const key='cst_SYNTHETIC_DEVELOPMENT_KEY_NOT_A_CREDENTIAL';
  await page.route('**/api/v1/developer/clients**',route=>{
    const method=route.request().method();if(method!=='GET'){writes.push(method);expect(route.request().headers()['x-csrf-token']).toBe('fixture-token');}
    if(method==='POST'){expect(route.request().postDataJSON()).toMatchObject({name:'Test integration',scopes:['nearby']});active=true;return route.fulfill({status:201,json:{id,apiKey:key,expiresAt:'2027-01-01T00:00:00Z'}});}
    if(method==='DELETE'){active=false;return route.fulfill({status:204});}
    return route.fulfill({json:active?[{id,name:'Test integration',suffix:'FIXTURE',createdAt:date,expiresAt:'2027-01-01T00:00:00Z',revokedAt:null,lastUsedAt:null,scopes:['nearby']}]:[]});
  });
  await page.goto('/developer');await page.getByLabel('Key name').fill('Test integration');await page.getByRole('button',{name:'Create key',exact:true}).click();
  await expect(page.getByRole('region',{name:'One-time API key'})).toContainText(key);await page.getByRole('button',{name:'Done'}).click();
  await expect(page.getByText(key,{exact:true})).toHaveCount(0);expect(await page.evaluate(()=>JSON.stringify(localStorage))).not.toContain(key);
  const revoke = page.getByRole('button', { name: 'Revoke', exact: true });
  await revoke.click();
  await expect(page.getByRole('heading', { name: 'Revoke this credential?' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(revoke).toBeFocused();
  expect(writes).toEqual(['POST']);
  await revoke.click();
  await page.getByRole('button', { name: 'Confirm revoke', exact: true }).click();
  await expect.poll(() => writes).toEqual(['POST','DELETE']);
});
for(const width of [1440,1280,1024,768,390,360])test(`visual layouts and no horizontal overflow at ${width}px`,async({page})=>{
  await fixture(page);await page.setViewportSize({width,height:900});mkdirSync('../tmp/v3/screenshots',{recursive:true});
  const samples=[];
  for(const path of ['/','/map','/routes','/journeys','/alerts','/history','/insights','/locations','/developer','/settings','/login','/register','/offline.html']){
    await page.goto(path);if(path==='/map'){await page.getByRole('button',{name:'Manali',exact:true}).click();await expect(page.getByRole('button',{name:event.title})).toBeVisible();}
    await expect(page.getByRole('heading',{level:1})).toBeVisible();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`${path} at ${width}`).toBe(true);
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    await page.screenshot({path:`../tmp/v3/screenshots/${path==='/'?'landing':path.slice(1).replace('.html','')}-${width}.png`,fullPage:true});
    samples.push({path,...await page.evaluate(()=>({scrollWidth:document.documentElement.scrollWidth,width:innerWidth,domNodes:document.querySelectorAll('*').length}))});
  }
  writeFileSync(`../tmp/v3/layout-${width}.json`,JSON.stringify(samples,null,2));
});
const mapTranslations = {
  en: { heading: 'Hazard map', menu: 'Open navigation', map: 'Map', community: 'Community reports' },
  hi: { heading: 'आपदा मानचित्र', menu: 'नेविगेशन खोलें', map: 'मानचित्र', community: 'सामुदायिक रिपोर्ट' },
};

for (const [language, labels] of Object.entries(mapTranslations)) {
  for (const width of [320, 360, 390, 768, 1440]) {
    test(`map reflows and remains operable at ${width}px in ${language}`, async ({ page }) => {
      await fixture(page);
      await page.setViewportSize({ width, height: 900 });
      await page.addInitScript(locale => localStorage.setItem('custerra.language', locale), language);
      await page.goto('/map');
      await expect(page.locator('html')).toHaveAttribute('lang', language);
      await expect(page.getByRole('heading', { name: labels.heading, level: 1 })).toBeVisible();
      await expect(page.getByRole('link', { name: labels.community })).toBeVisible();
      await expect(page.locator('.workspace-wordmark')).toBeVisible();
      await page.getByRole('button', { name: 'Manali', exact: true }).click();
      const report = page.getByRole('button', { name: event.title });
      await expect(report).toBeVisible();

      async function checkWidth(state: string) {
        const layout = await page.evaluate(() => {
          const { clientWidth, scrollWidth } = document.documentElement;
          const controls = [...document.querySelectorAll(
            '.workspace-header, .workspace-header a, .workspace-header button, .explorer-page .feature-actions > *, .explore-stage, .explore-search input, .map-frame .leaflet-control',
          )];
          const outside = controls.filter(element => {
            const { width, left, right } = element.getBoundingClientRect();
            return width > 0 && (left < -1 || right > clientWidth + 1);
          }).map(element => element.getAttribute('aria-label') ?? element.className);
          return { clientWidth, scrollWidth, outside };
        });
        expect(layout.outside, state).toEqual([]);
        expect(layout.scrollWidth, state).toBeLessThanOrEqual(layout.clientWidth);
      }

      await checkWidth('map and source reports');
      if (width <= 580) {
        const menu = page.getByRole('button', { name: labels.menu });
        await menu.focus();
        await page.keyboard.press('Enter');
        const current = page.locator('#workspace-navigation').getByRole('link', { name: labels.map, exact: true });
        await expect(current).toBeFocused();
        await page.keyboard.press('Escape');
        await expect(menu).toBeFocused();
        await expect(menu).toHaveAttribute('aria-expanded', 'false');
      }

      if (width <= 760) {
        const search = page.locator('.mobile-search-toggle');
        await search.focus();
        await page.keyboard.press('Enter');
        await expect(search).toHaveAttribute('aria-expanded', 'true');
        await page.keyboard.press('Tab');
        await expect(page.locator('.place-disclosure summary')).toBeFocused();
      }
      await expect(page.locator('input[name="latitude"]')).toBeVisible();
      await expect(page.locator('.leaflet-control-zoom-in')).toBeVisible();
      await checkWidth('search and map controls');

      await report.focus();
      await page.keyboard.press('Enter');
      const selected = page.locator('#panel-tab-evidence');
      await expect(selected).toHaveAttribute('aria-selected', 'true');
      await selected.focus();
      await page.keyboard.press('ArrowRight');
      await expect(page.locator('#panel-tab-alerts')).toBeFocused();
      await checkWidth('selected evidence and open inspection panel');
      if (width === 360) {
        await page.evaluate(() => { document.documentElement.style.fontSize = '26px'; });
        await checkWidth('selected evidence with enlarged text');
      }
    });
  }
}

test('light appearance, reduced motion, short viewport and zoom remain usable',async({page})=>{
  await fixture(page);await page.setViewportSize({width:1280,height:600});await page.emulateMedia({reducedMotion:'reduce'});await page.goto('/settings');
  await page.getByRole('button',{name:'Light',exact:true}).click();await expect(page.locator('.operational')).toHaveAttribute('data-theme','light');
  await page.getByRole('link',{name:'Map',exact:true}).click();await expect(page.locator('.operational')).toHaveAttribute('data-theme','light');
  await page.screenshot({path:'../tmp/v3/screenshots/explore-light-short.png',fullPage:true});
  await page.evaluate(()=>{document.documentElement.style.zoom='1.25';});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.screenshot({path:'../tmp/v3/screenshots/explore-light-zoom125.png',fullPage:true});
  expect(await page.locator('.workspace-content > main').evaluate(el=>getComputedStyle(el).animationName)).toBe('none');
});
test('bounded dense evidence renders a finite list and inspection does not query providers',async({page})=>{
  await fixture(page);const items=Array.from({length:1700},(_,i)=>({event:{...event,externalId:`dense-${i}`,title:`Development fixture ${i}`,latitude:32.24+i/100000,longitude:77.19+i/100000},distanceKm:i/100}));let reads=0;
  await page.route('**/api/v1/hazards/nearby**',route=>{reads++;return route.fulfill({json:{...nearby,items}});});
  await page.goto('/map');const start=Date.now();await page.getByRole('button',{name:'Manali',exact:true}).click();await expect(page.locator('.event-card')).toHaveCount(50);
  await page.getByRole('button',{name:'Show more evidence',exact:true}).click();await expect(page.locator('.event-card')).toHaveCount(100);expect(reads).toBe(1);
  const markers=await page.locator('.hazard-marker,.hazard-cluster').count();expect(markers).toBeLessThanOrEqual(300);
  mkdirSync('../tmp/v3',{recursive:true});writeFileSync('../tmp/v3/dense-evidence.json',JSON.stringify({scope:'Synthetic 1700-event fixture; local installed Chrome; not a before/after benchmark',elapsedMs:Date.now()-start,renderedCards:100,markers,nearbyRequests:reads,browser:page.context().browser()?.version()},null,2));
});
test('snapshot charts preserve incomplete evidence and original record counts',async({page})=>{
  await fixture(page);
  await page.route('**/api/v1/history/earthquakes**',route=>route.fulfill({json:{id,modelVersion:'fixture',query:{latitude:0,longitude:0,radiusKm:100,from:'2026-01-01T00:00:00Z',to:date,minMagnitude:4},fetchedAt:date,eventCount:2,exposureYears:.8,annualFrequency:null,truncated:true,events:[{...event,measurements:{magnitude:4.2}},{...event,externalId:'other',measurements:{magnitude:5.3}}],source,explanation:'Synthetic incomplete response, not a forecast.'}}));
  await page.goto('/history');await page.getByText('Open a snapshot by ID', { exact: true }).click();await page.getByLabel('Saved snapshot ID').fill(id);await page.getByRole('button',{name:'Load snapshot',exact:true}).click();
  await expect(page.getByRole('img',{name:/<4: 0; 4–<5: 1; 5–<6: 1/})).toBeVisible();await expect(page.getByText('Unavailable — incomplete catalog response')).toBeVisible();
  await page.getByRole('button', { name: 'Show event map' }).click();
  await expect(page.getByLabel('Map of earthquake catalog locations in the retrieved snapshot')).toBeVisible();
  await page.getByText('Stored event evidence (2)', { exact: true }).click();
  const buttons = page.getByRole('button', { name: /Locate Development fixture/ });
  await buttons.first().focus();
  await page.keyboard.press('Enter');
  await expect(buttons.first()).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('region',{name:'Historical result'}).screenshot({path:'../tmp/v3/screenshots/history-result.png'});
});

test('retired and unknown pages recover through Custerra navigation', async ({ page }) => {
  await fixture(page);
  for (const path of ['/disasters', '/missing-page']) {
    const response = await page.goto(path);
    expect(response?.status()).toBe(404);
    await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
  }
  await page.getByRole('link', { name: 'Open hazard map', exact: true }).click();
  await expect(page).toHaveURL(/\/map$/);
  await page.goto('/dashboard');
  await expect(page.getByRole('heading', { name: 'Hazard map', exact: true })).toBeVisible();
  await page.goto('/profile');
  await expect(page).toHaveURL(/\/settings$/);
});

test('saved history replays only recorded observations in chronological order', async ({ page }) => {
  await fixture(page);
  await page.clock.install();
  const query = { latitude: 0, longitude: 0, radiusKm: 100, from: '2026-01-01T00:00:00Z', to: date, minMagnitude: 4 };
  const summary = { id, query, fetchedAt: date, eventCount: 2, truncated: false };
  await page.route('**/api/v1/history/earthquakes?page=0', route => route.fulfill({ json: { snapshots: [summary], hasNext: false } }));
  await page.route(`**/api/v1/history/earthquakes/${id}`, route => route.fulfill({ json: {
    ...summary, modelVersion: 'fixture', exposureYears: .8, annualFrequency: 2.5, source, explanation: 'Synthetic replay fixture.',
    events: [{ ...event, title: 'Later synthetic observation', externalId: 'later' },
      { ...event, title: 'Earlier synthetic observation', externalId: 'earlier', startedAt: '2026-06-01T12:00:00Z' }],
  } }));
  await page.goto('/history');
  await page.getByRole('button', { name: 'Browse saved history' }).click();
  await page.getByRole('button', { name: /2 observations · saved/ }).click();
  await page.getByText('Stored event evidence (2)', { exact: true }).click();
  await page.getByRole('button', { name: 'Start replay' }).click();
  await page.getByRole('button', { name: 'Pause replay' }).click();
  await expect(page.getByText(/Observation 1 of 2/)).toBeVisible();
  await expect(page.getByRole('link', { name: 'Earlier synthetic observation' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Later synthetic observation' })).toHaveCount(0);
  await page.clock.fastForward(1500);
  await expect(page.getByText(/Observation 1 of 2/)).toBeVisible();
  await page.getByLabel('Playback speed').selectOption('4');
  await page.getByRole('button', { name: 'Resume replay' }).click();
  await page.clock.runFor(300);
  await expect(page.getByRole('link', { name: 'Later synthetic observation' })).toBeVisible();
  await page.getByRole('button', { name: 'Previous observation' }).click();
  await expect(page.getByRole('link', { name: 'Later synthetic observation' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Show all observations' }).click();
  await expect(page.getByRole('link', { name: 'Later synthetic observation' })).toBeVisible();
});
