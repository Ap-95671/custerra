const title = document.getElementById('title');
const status = document.getElementById('status');
const reports = document.getElementById('reports');
const refresh = document.getElementById('refresh');
const source = document.getElementById('source');
const settings = new URLSearchParams(location.search);
const requested = settings.get('view') ?? 'warnings';
const states = /^[A-Z]{2}$/;
const time = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });
let latest = null;
let target;

if (settings.get('theme') === 'light') document.documentElement.dataset.theme = 'light';
if (requested === 'warnings' && states.test(settings.get('area') ?? '')) {
  const area = settings.get('area');
  title.textContent = 'Official weather alerts · ' + area;
  source.textContent = 'National Weather Service';
  target = '/api/v1/intelligence/warnings/nws/' + area;
} else if (requested === 'earthquakes') {
  const coordinates = ['latitude', 'longitude'].map(name => settings.get(name));
  const radius = settings.get('radiusKm') ?? '100';
  const [lat, lon] = coordinates.map(Number);
  const km = Number(radius);
  if (coordinates.every(value => value?.trim()) && Number.isFinite(lat) && Math.abs(lat) <= 90
    && Number.isFinite(lon) && Math.abs(lon) <= 180 && Number.isFinite(km) && km >= 1 && km <= 1000) {
    title.textContent = 'Nearby earthquake observations';
    source.textContent = 'U.S. Geological Survey';
    source.href = 'https://earthquake.usgs.gov/';
    target = '/api/v1/hazards/nearby?' + new URLSearchParams({
      latitude: String(lat), longitude: String(lon), radiusKm: String(km), days: '7', provider: 'USGS', hazardType: 'EARTHQUAKE',
    });
  }
}

function render() {
  if (!latest) return;
  const warnings = requested === 'warnings';
  const acquired = Date.parse(warnings ? latest.retrievedAt : latest.fetchedAt);
  reports.replaceChildren();
  if (!Number.isFinite(acquired) || latest.coverage === 'UNAVAILABLE' || latest.coverageStatus === 'UNAVAILABLE') {
    status.textContent = 'Source coverage is unavailable. Check the issuing agency.';
    return;
  }
  if (warnings && (Date.now() - acquired > 120_000 || acquired - Date.now() > 30_000)) {
    status.textContent = 'This bulletin is out of date. Refresh or check the issuing agency.';
    return;
  }
  const rows = warnings ? latest.warnings.filter(item => Date.parse(item.expiresAt) > Date.now())
    : latest.items.map(row => ({ title: row.event.title, sourceUrl: row.event.sourceUrl, issuedAt: row.event.startedAt, area: row.distanceKm.toFixed(1) + ' km from the search point' }));
  for (const item of rows.slice(0, 5)) {
    try {
      const url = new URL(item.sourceUrl);
      if (url.protocol !== 'https:' || url.username || url.password ||
        (warnings ? !/(^|\.)weather\.gov$/.test(url.hostname) : url.hostname !== 'earthquake.usgs.gov')) continue;
      const row = document.createElement('li');
      const link = document.createElement('a');
      link.href = url.href; link.textContent = item.title; link.target = '_blank'; link.rel = 'noopener noreferrer';
      const details = document.createElement('p');
      const stamp = Date.parse(item.issuedAt);
      details.textContent = item.area + (Number.isFinite(stamp) ? ' · ' + time.format(stamp) : '');
      row.append(link, details);
      reports.append(row);
    } catch { /* Skip an unusable source link. */ }
  }
  const count = reports.childElementCount;
  status.textContent = 'Source checked ' + time.format(acquired) + '. '
    + (count ? 'Showing ' + count + ' retrieved reports.' : 'No displayable reports in this response.')
    + ' Coverage is limited.';
}

async function load() {
  refresh.disabled = true;
  reports.replaceChildren();
  latest = null;
  status.textContent = 'Checking public source coverage…';
  try {
    const result = await fetch(target, { credentials: 'omit', cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(16000) });
    if (!result.ok) throw new Error();
    const bulletin = await result.json();
    if (!Array.isArray(requested === 'warnings' ? bulletin.warnings : bulletin.items)) throw new Error();
    latest = bulletin;
    render();
  } catch {
    latest = null;
    reports.replaceChildren();
    status.textContent = 'Source coverage is unavailable. Check the issuing agency.';
  } finally { refresh.disabled = false; }
}

if (target) {
  refresh.addEventListener('click', load);
  void load();
  if (requested === 'warnings') setInterval(render, 15000);
} else {
  status.textContent = 'Set a U.S. state code or valid earthquake search coordinates in the widget URL.';
}
