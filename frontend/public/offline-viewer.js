import { readCopies, removeCopy, STORAGE_KEY } from './offline-store.js';
import { plotRoute } from './offline-geometry.js';
const container = document.getElementById('copies');
const message = document.getElementById('message');
function add(parent, tag, value) { const node = document.createElement(tag); node.textContent = value; parent.append(node); return node; }
function label(value, fallback = 'Not reported') {
  if (!value || value.toUpperCase() === 'UNKNOWN') return fallback;
  if (value === 'TRUNCATED') return 'Result limit reached';
  if (value === 'NOT_CONFIGURED' || value.startsWith('NOT_CONFIGURED:')) return 'Source unavailable in this installation';
  if (value === 'OBSERVED_EVENT') return 'Observation';
  if (!/^[A-Z]+(?:_[A-Z0-9]+)*$/.test(value)) return value;
  const words = value.toLowerCase().replaceAll('_', ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}
function time(value) {
  return value ? new Date(value).toLocaleString(undefined, { timeZoneName: 'short' }) : 'Unavailable';
}
function evidence(parent, match) {
  const line = add(parent, 'p', `${match.event.title} · ${match.event.source} · ${match.event.source === 'FIRMS' ? 'Thermal detection' : label(match.event.hazardType, 'Earthquake')} · ${label(match.event.informationType, 'Observation')} · ${time(match.event.startedAt)} · ${match.distanceKm.toFixed(1)} km from segment ${match.segmentIndex + 1}`);
  try { const url = new URL(match.event.sourceUrl); if (url.protocol === 'https:' && !url.username && !url.password) { const a = add(line, 'a', ' Source (requires connection)'); a.href = url.href; a.rel = 'noreferrer'; } } catch { /* Invalid evidence links are not navigable. */ }
}

function drawRoute(parent, points) {
  const canvas = document.createElement('canvas');
  canvas.width = 900;
  canvas.height = 240;
  canvas.className = 'route-sketch';
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', 'Saved route shape from start to end. Coordinate list follows.');
  const context = canvas.getContext('2d');
  if (!context) return;
  const projected = plotRoute(points, canvas.width, canvas.height, 24);
  context.strokeStyle = '#86b9aa';
  context.lineWidth = 3.5;
  context.lineJoin = 'round';
  context.beginPath();
  context.moveTo(...projected[0]);
  for (const point of projected.slice(1)) context.lineTo(...point);
  context.stroke();
  for (const [label, point] of [['Start', projected[0]], ['End', projected.at(-1)]]) {
    const [x, y] = point;
    context.beginPath();
    context.arc(x, y, 4, 0, Math.PI * 2);
    context.fillStyle = label === 'Start' ? '#a4cbbc' : '#eda478';
    context.fill();
  }
  parent.append(canvas);
  add(parent, 'p', 'Saved route shape · green start, orange end. Geographic basemap and surrounding hazards require a connection.');
}

function render() {
  container.replaceChildren();
  try {
    const copies = readCopies(localStorage);
    document.getElementById('connection').textContent = navigator.onLine ? '' : 'You’re offline. New reports are unavailable.';
    message.textContent = copies.length
      ? `${copies.length} saved ${copies.length === 1 ? 'copy' : 'copies'}. Evidence may be out of date.`
      : 'No offline copies. Save a journey while online to read it here.';
    document.getElementById('clear').disabled = !copies.length;
    for (const copy of copies) {
      const journey = copy.journey; const assessment = journey.assessment;
      const card = add(container, 'section', ''); add(card, 'h2', journey.name);
      add(card, 'p', `Saved ${time(copy.savedAt)}. Expires ${time(Date.parse(copy.savedAt) + 7 * 86400000)}.`);
      add(card, 'p', `Journey status when saved: ${label(journey.status)}`);
      add(card, 'p', `Last complete check: ${journey.lastCheckedAt ? time(journey.lastCheckedAt) : 'No complete check yet'} · last attempt: ${journey.lastAttemptAt ? time(journey.lastAttemptAt) : 'Never'}`);
      for (const checkpoint of journey.providerCheckpoints || []) add(card, 'p', `${checkpoint.provider} last successful evidence check: ${time(checkpoint.lastSuccessfulCheck)}`);
      if (journey.lastError) add(card, 'p', `Last saved check error: ${label(journey.lastError)}. Previously saved reports may be out of date.`);
      add(card, 'p', `Corridor ${journey.route.corridorKm} km · magnitude ≥ ${journey.route.minMagnitude} · lookback ${journey.route.days} days`);
      if(journey.generatedGeometry)add(card,'p',`${journey.generatedGeometry.originName} → ${journey.generatedGeometry.destinationName}`);
      if(Date.now()-Date.parse(copy.savedAt)>86400000)add(card,'p','This copy is over 24 hours old. Refresh it online before relying on its timestamps.');
      add(card, 'h3', `Saved route shape`);
      drawRoute(card, journey.route.points);
      const coordinateList = add(card, 'details', '');
      add(coordinateList, 'summary', 'Read saved coordinates (first 100)');
      const points = add(coordinateList, 'ol', '');
      for (const point of journey.route.points.slice(0,100)) add(points, 'li', `${point.latitude}, ${point.longitude}`);
      add(card, 'h3', 'Saved reports near the route');
      if (assessment) {
        add(card, 'p', `Assessed ${time(assessment.assessedAt)} · ${assessment.lengthKm.toFixed(1)} km`);
        add(card, 'p', `Saved data coverage: ${label(assessment.coverageStatus)}`);
        for (const source of assessment.providerStatuses || []) add(card, 'p', `${source.provider}: ${label(source.coverageStatus)} · ${source.limitations.map(note => label(note)).join(' · ')}`);
        if (assessment.truncated) add(card, 'p', 'Incomplete catalog coverage: matching observations may be missing.');
        add(card, 'p', assessment.explanation);
        for (const match of assessment.matches) evidence(card, match);
        if (!assessment.matches.length) add(card, 'p', assessment.coverageStatus === 'UNAVAILABLE'
          ? 'Hazard sources were unavailable at the time of this check.'
          : 'No reports matched the route filters in this saved check. This does not establish safety.');
      } else add(card, 'p', 'No assessment was available when this copy was saved.');
      if(copy.areaEvidence){
        const saved=copy.areaEvidence;add(card,'h3','Saved warning and event areas');
        if(saved.error)add(card,'p',`Last area-check status: ${saved.error}. Earlier evidence is retained with its original time.`);
        const areas=saved.assessment;
        if(areas){add(card,'p',`Assessed ${time(areas.assessedAt)} · coverage ${label(areas.coverageStatus)} · from original segment ${(saved.fromSegment ?? 0)+1}. Source geometry intersections do not establish physical impact.`);
          for(const item of areas.items){const e=item.event;add(card,'p',`${e.title} · ${e.source} · ${label(e.informationType)} · state at saved assessment: ${label(item.state)}. Issued ${time(e.issuedAt)}; retrieved ${time(e.retrievedAt)}.`);add(card,'p',`Original segments ${item.spatial.segmentIndices.map(i=>i+1).join(', ')||'Unassessed'} · length within source polygon ${item.spatial.lengthWithinKm===null?'Not assessed':item.spatial.lengthWithinKm.toFixed(2)+' km'}.`);if(e.expiresAt)add(card,'p',`Source expiry/closure: ${time(e.expiresAt)}. This offline reader does not obtain new cancellations or updates.`);if(e.description)add(card,'p',e.description);try{const url=new URL(e.sourceUrl);if(url.protocol==='https:'&&!url.username&&!url.password){const a=add(card,'a','Original source (requires connection)');a.href=url.href;a.rel='noreferrer';}}catch{/* Invalid source links stay inert. */}}
          if(!areas.items.length)add(card,'p',areas.coverageStatus==='UNAVAILABLE'?'Source feeds were unavailable at the time of this check.':'No reported areas intersected the route in this saved check. Warnings without map boundaries may be missing.');
        }else add(card,'p','No source-area assessment was saved.');
      }
      add(card, 'h3', 'Saved journey notices');
      for (const notice of copy.notices) { evidence(card, notice.evidence); add(card, 'p', `${time(notice.createdAt)} · ${label(notice.type, 'Journey notice')} · ${notice.explanation}`); }
      if (!copy.notices.length) add(card, 'p', 'No notices in this copy.');
      const remove = add(card, 'button', 'Remove this offline copy'); remove.type = 'button';
      remove.onclick = () => { try { removeCopy(localStorage, copy.server, journey.id); render(); } catch { message.textContent = 'Could not remove the copy. Check browser storage permissions.'; } };
    }
  } catch { message.textContent = 'Browser storage is unavailable. Offline copies cannot be read.'; }
}
document.getElementById('clear').onclick = () => { try { localStorage.removeItem(STORAGE_KEY); render(); } catch { message.textContent = 'Could not clear offline copies. Check browser storage permissions.'; } };
window.addEventListener('storage', render);
window.addEventListener('online',render);window.addEventListener('offline',render);
render();
// Purge expired copies even if this reader remains open for a long time.
setInterval(render, 60000);
