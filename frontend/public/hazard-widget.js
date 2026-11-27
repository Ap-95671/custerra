const title = document.getElementById('title');
const status = document.getElementById('status');
const reports = document.getElementById('reports');
const refresh = document.getElementById('refresh');
const source = document.getElementById('source');
const panel = document.getElementById('map-panel');
const canvas = document.getElementById('earthquake-map');
const selection = document.getElementById('map-selection');
const settings = new URLSearchParams(location.search);
const view = settings.get('view') ?? 'warnings';
const state = settings.get('area') ?? '';
const coordinates = ['latitude','longitude'].map(name => settings.get(name));
const [latitude,longitude] = coordinates.map(Number);
const radiusKm = Number(settings.get('radiusKm') ?? '100');
const hazard = settings.get('hazard') ?? 'all';
const areaValid = /^[A-Z]{2}$/.test(state);
const coordinatesValid = coordinates.every(value => value?.trim()) && Number.isFinite(latitude) && Math.abs(latitude) <= 90
  && Number.isFinite(longitude) && Math.abs(longitude) <= 180 && Number.isFinite(radiusKm) && radiusKm >= 1 && radiusKm <= 1000;
const dated = new Intl.DateTimeFormat(undefined,{ dateStyle:'medium',timeStyle:'short' });
const warningApi = '/api/v1/intelligence/warnings/nws/' + state;
const quakeApi = '/api/v1/hazards/nearby?' + new URLSearchParams({
  latitude: String(latitude), longitude: String(longitude), radiusKm: String(radiusKm), days: '7', provider: 'USGS', hazardType: 'EARTHQUAKE',
});
const providers = [];
let results = [];
let currentMap = [];
let renderedPoints = [];
let focused = null;
let zoom = 1;

if (settings.get('theme') === 'light') document.documentElement.dataset.theme = 'light';
if (view === 'warnings' && areaValid) {
  title.textContent = 'Official weather alerts · ' + state;
  providers.push({ kind: 'warnings', target: warningApi, name: 'National Weather Service' });
} else if (['earthquakes','map'].includes(view) && coordinatesValid) {
  title.textContent = view === 'map' ? 'Nearby earthquake map' : 'Nearby earthquake observations';
  providers.push({ kind: 'earthquakes', target: quakeApi, name: 'U.S. Geological Survey' });
} else if (view === 'regional' && ['all','warnings','earthquakes'].includes(hazard)
    && (hazard === 'earthquakes' || areaValid) && (hazard === 'warnings' || coordinatesValid)) {
  title.textContent = 'Regional hazard evidence' + (areaValid ? ' · ' + state : '');
  if (hazard !== 'earthquakes') providers.push({ kind:'warnings', target:warningApi, name:'National Weather Service' });
  if (hazard !== 'warnings') providers.push({ kind:'earthquakes', target:quakeApi, name:'U.S. Geological Survey' });
}

function renderMap() {
  if (panel.hidden) return;
  const context = canvas.getContext('2d');
  if (!context) return;
  const theme = getComputedStyle(document.documentElement);
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  if (!width || !height) return;
  const scale = Math.min(devicePixelRatio,2);
  canvas.width = Math.round(width*scale);
  canvas.height = Math.round(height*scale);
  context.scale(scale,scale);
  const spacing = Math.min(width,height) * .44 * zoom;
  const origin = { x: width/2, y: height/2 };
  context.strokeStyle = theme.getPropertyValue('--line').trim();
  for (let i=-3;i<=3;i++) {
    context.beginPath();
    context.moveTo(origin.x+i*spacing/3,0); context.lineTo(origin.x+i*spacing/3,height);
    context.moveTo(0,origin.y+i*spacing/3); context.lineTo(width,origin.y+i*spacing/3);
    context.stroke();
  }
  context.strokeStyle = theme.getPropertyValue('--muted').trim();
  context.beginPath(); context.arc(origin.x,origin.y,spacing,0,Math.PI*2); context.stroke();
  context.fillStyle = theme.getPropertyValue('--muted').trim();
  context.font = '12px system-ui,sans-serif';
  context.fillText('N',origin.x+5,15);
  context.fillText('Search center',origin.x+5,origin.y-5);
  renderedPoints = [];
  for (const row of currentMap) {
    const longitudeDelta = ((row.longitude-longitude+540)%360)-180;
    const x = origin.x + longitudeDelta * 111.2 * Math.cos(latitude*Math.PI/180) / radiusKm * spacing;
    const y = origin.y - (row.latitude-latitude)*111.2 / radiusKm * spacing;
    if (x<0 || x>width || y<0 || y>height) continue;
    renderedPoints.push({ row,x,y });
    context.beginPath();
    context.fillStyle = focused === row.title ? theme.getPropertyValue('--text').trim() : theme.getPropertyValue('--focus').trim();
    context.arc(x,y,focused === row.title ? 8 : 4.5,0,Math.PI*2);
    context.fill();
  }
}

function choose(row) {
  focused = row?.title ?? null;
  selection.textContent = row ? row.title + ' · ' + row.area : '';
  renderMap();
}

function rowsFor(provider,data) {
  if (!data || data.coverage === 'UNAVAILABLE' || data.coverageStatus === 'UNAVAILABLE') return { message: provider.name + ' coverage unavailable.' };
  const warnings = provider.kind === 'warnings';
  const acquired = Date.parse(warnings ? data.retrievedAt : data.fetchedAt);
  if (!Number.isFinite(acquired)) return { message: provider.name + ' coverage unavailable.' };
  if (warnings && (Date.now() - acquired > 120_000 || acquired - Date.now() > 30_000)) {
    return { message: 'This bulletin is out of date. Refresh or check the issuing agency.' };
  }
  const entries = warnings ? data.warnings.filter(row => Date.parse(row.expiresAt) > Date.now()) :
    data.items.map(row => ({
      title: row.event.title, sourceUrl: row.event.sourceUrl, issuedAt: row.event.startedAt,
      latitude: row.event.latitude, longitude: row.event.longitude, area: row.distanceKm.toFixed(1) + ' km from the search point',
    }));
  const rows = [];
  for (const row of entries) {
    try {
      if (typeof row.title !== 'string' || typeof row.area !== 'string') continue;
      const href = new URL(row.sourceUrl);
      if (href.protocol !== 'https:' || href.username || href.password ||
        (warnings ? !/(^|\.)weather\.gov$/.test(href.hostname) : href.hostname !== 'earthquake.usgs.gov')) continue;
      rows.push({ ...row, href: href.href });
      if (rows.length >= (view==='map' || view==='regional' ? 20 : 5)) break;
    } catch { /* Ignore an invalid source link. */ }
  }
  return { rows, message: provider.name + ' checked ' + dated.format(acquired) + '. Showing ' + rows.length + ' retrieved reports. Coverage is limited.' };
}

function render() {
  reports.replaceChildren();
  currentMap = [];
  const messages = [];
  results.forEach(({ provider, data }) => {
    const { message,rows } = rowsFor(provider,data);
    messages.push(message);
    for (const row of rows ?? []) {
      const item = document.createElement('li');
      const link = document.createElement('a');
      link.href = row.href;
      link.textContent = row.title;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      const stamp = Date.parse(row.issuedAt);
      const details = document.createElement('p');
      details.textContent = row.area + (Number.isFinite(stamp) ? ' · ' + dated.format(stamp) : '');
      item.append(link, details);
      if ((view==='map' || view==='regional') && Number.isFinite(row.latitude) && Math.abs(row.latitude)<=90
        && Number.isFinite(row.longitude) && Math.abs(row.longitude)<=180) {
        currentMap.push(row);
        const focusButton = document.createElement('button');
        focusButton.type = 'button';
        focusButton.textContent = 'Show on map';
        focusButton.setAttribute('aria-label','Show on map: ' + row.title);
        focusButton.addEventListener('click',() => choose(row));
        item.append(focusButton);
      }
      reports.append(item);
    }
  });
  status.textContent = messages.join(' ');
  panel.hidden = !currentMap.length;
  renderMap();
}

async function load() {
  refresh.disabled = true;
  results = [];
  reports.replaceChildren();
  panel.hidden = true;
  focused = null;
  selection.textContent = '';
  status.textContent = 'Checking public source coverage…';
  try {
    results = await Promise.all(providers.map(async provider => {
      try {
        const result = await fetch(provider.target, { credentials:'omit',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(16_000) });
        if (!result.ok) throw new Error();
        const data = await result.json();
        if (!Array.isArray(provider.kind === 'warnings' ? data.warnings : data.items)) throw new Error();
        return { provider,data };
      } catch { return { provider,data:null }; }
    }));
    render();
  } finally { refresh.disabled = false; }
}

if (providers.length) {
  source.textContent = providers[0].name;
  source.href = providers[0].kind==='warnings' ? 'https://www.weather.gov/' : 'https://earthquake.usgs.gov/';
  if (providers.length > 1) {
    const quakeSource = document.createElement('a');
    quakeSource.href = 'https://earthquake.usgs.gov/';
    quakeSource.textContent = 'U.S. Geological Survey';
    quakeSource.target = '_blank';
    quakeSource.rel = 'noreferrer noopener';
    source.after(quakeSource);
  }
  refresh.addEventListener('click',load);
  void load();
  if (providers.some(provider => provider.kind==='warnings')) setInterval(() => { if (results.length) render(); },15_000);
  if (view==='map' || view==='regional') {
    new ResizeObserver(renderMap).observe(canvas);
    document.getElementById('zoom-in').addEventListener('click',() => { zoom=Math.min(4,zoom*1.5); renderMap(); });
    document.getElementById('zoom-out').addEventListener('click',() => { zoom=Math.max(.5,zoom/1.5); renderMap(); });
    document.getElementById('map-reset').addEventListener('click',() => { zoom=1; choose(null); });
    canvas.addEventListener('click',event => {
      const nearest = renderedPoints.find(point => Math.hypot(event.offsetX-point.x,event.offsetY-point.y)<=9);
      if (nearest) choose(nearest.row);
    });
  }
} else {
  status.textContent = 'Set a U.S. state code or valid earthquake search coordinates in the widget URL.';
}
