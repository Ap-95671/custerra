import reference from '../../public/emergency-reference.json';
import { displayLabel } from './utils/displayLabels';
import { isFreshBulletin, officialAreas, type Bulletin } from './api/officialWarningApi';
import type { Nearby } from '../types/hazard';
import type { ArchivedReports } from '../types/history';
import type { Journey } from '../types/journey';
import type { ClimateProfile } from '../types/climate';
import { floodMethod } from './research/floodScenario';
import type { SavedAreas } from '../types/intelligence';

export type Topic = 'current' | 'official' | 'history' | 'travel' | 'preparedness' | 'satellite' | 'methodology' | 'climate' | 'exposure' | 'simulation' | 'flood_archive' | 'cyclone_advisories';
export type Intent = { topic: Topic; hazard: string | null; hazards?: string[] };
export type Citation = { name: string; url: string; at?: string; timeLabel?: string };
type Reading = {
  title: string; source: Citation; detail?: string; instruction?: string;
  language?: string; expiresAt?: string;
};
export type Briefing = {
  title: string;
  summary: string;
  citations: Citation[];
  records?: Reading[];
  checkedAt?: string;
  coverage?: string[];
  next?: { label: string; to: string };
  ownerId?: string;
};

const science = {
  name: 'U.S. Geological Survey · Earthquake science',
  url: 'https://www.usgs.gov/faqs/can-you-predict-earthquakes',
};
const firms = { name: 'NASA FIRMS · Product interpretation', url: 'https://firms.modaps.eosdis.nasa.gov/' };
const providerNames: Readonly<Record<string, string>> = {
  USGS: 'U.S. Geological Survey', FIRMS: 'NASA FIRMS', GDACS: 'GDACS',
  NWS: 'National Weather Service', EONET: 'NASA EONET', SACHET: 'NDMA SACHET',
};

const hazards: ReadonlyArray<[string, RegExp, string]> = [
  ['FLOOD', /\bflood(?:s|ing)?\b/i, 'Flood'],
  ['EARTHQUAKE', /\b(?:earthquakes?|seismic)\b/i, 'Earthquake'],
  ['WILDFIRE', /\b(?:wildfires?|thermal anomalies|hotspots)\b/i, 'Wildfire'],
  ['TSUNAMI', /\btsunamis?\b/i, 'Tsunami'],
  ['TORNADO', /\btornado(?:es)?\b/i, 'Tornado'],
  ['SEVERE_WEATHER', /\b(?:extreme heat|heat waves?)\b/i, 'Extreme heat'],
  ['CYCLONE', /\b(?:cyclones?|hurricanes?|typhoons?)\b/i, 'Tropical cyclone'],
];

export function interpretQuestion(question: string): Intent | null {
  const matchedHazards = hazards.filter(([, pattern]) => pattern.test(question));
  const hazard = matchedHazards.length === 1 ? matchedHazards[0][0] : null;
  const multi = matchedHazards.length > 1 ? { hazards: matchedHazards.map(([family]) => family) } : {};
  if (/\b(?:flood footprints?|mapped flood extents?)\b/i.test(question)) return { topic: 'flood_archive', hazard: 'FLOOD' };
  if (/\b(?:cyclone advisories|hurricane advisories)\b/i.test(question)) return { topic: 'cyclone_advisories', hazard: 'CYCLONE' };
  if (/\b(?:climate profile|climate normal|ERA5|temperature trend|precipitation trend)\b/i.test(question))
    return { topic: 'climate', hazard };
  if (/\b(?:population exposure|infrastructure exposure)\b/i.test(question)) return { topic: 'exposure', hazard };
  if (/\b(?:flood simulation|simulation laboratory|inundation scenario)\b/i.test(question)) return { topic: 'simulation', hazard };
  const isPrediction = /\b(?:predict|prediction|foretell)\b/i.test(question);
  if (/\b(?:methodology|method|calculated|calculate|model|calibrate|score|research)\b/i.test(question)
      || (isPrediction && hazard === 'EARTHQUAKE')) return { topic: 'methodology', hazard };
  if (isPrediction) return null;
  if (/\b(?:prepare|preparedness|first aid|what (?:should|do) i do|safety tips|emergency kit)\b/i.test(question))
    return { topic: 'preparedness', hazard };
  if (/\b(?:historical|history|archives?|previous|past year)\b/i.test(question)) return { topic: 'history', hazard, ...multi };
  if (/\b(?:official|warnings?|bulletins?|alerts?)\b/i.test(question)) return { topic: 'official', hazard, ...multi };
  if (/\b(?:satellite|imagery|thermal|hotspots|firms|gibs)\b/i.test(question)) return { topic: 'satellite', hazard };
  if (/\b(?:travel|trip|route|journey|drive|driving|commute)\b/i.test(question)) return { topic: 'travel', hazard };
  if (/\b(?:current|latest|recent|observations?|nearby|reports?|happening)\b/i.test(question)) return { topic: 'current', hazard, ...multi };
  return null;
}

export function knowledgeBriefing(intent: Intent): Briefing | null {
  if (intent.topic === 'simulation') return {
    title: 'Flood simulation evidence',
    summary: 'The lab compares two user-specified water levels over a Mapzen elevation tile. It identifies connected terrain cells and compares supplied inventory points. Open the lab to run a scenario with chosen inputs.',
    citations: [{ name: 'USGS · Planar inundation method', url: floodMethod }],
    coverage: ['The model estimates a static extent within one tile. Official warnings and hydraulic forecasts are separate products.'],
    next: { label: 'Run a flood scenario', to: '/insights/simulation' },
  };
  if (intent.topic === 'exposure') return {
    title: 'Population and infrastructure evidence',
    summary: 'The population workspace calculates fractional modeled exposure from the installed WorldPop releases for Nepal, Bhutan and India. India uses R2025A v1 alpha. A separate public airport inventory counts mapped airport locations in a supplied footprint. USGS facility inventories are available for eligible NWS notices.',
    citations: [{ name: 'WorldPop · Nepal 2020', url: 'https://hub.worldpop.org/geodata/summary?id=50027' },
      { name: 'U.S. Geological Survey · Structures', url: 'https://carto.nationalmap.gov/arcgis/rest/services/structures/MapServer' }],
    next: { label: 'Open population exposure', to: '/insights/exposure' },
  };
  if (intent.topic === 'methodology') return {
    title: 'How Custerra assesses evidence',
    summary: intent.hazard === 'EARTHQUAKE'
      ? 'USGS distinguishes earthquake forecasts and long-term probabilities from exact prediction. Custerra describes observed earthquake activity within a selected area and time window. An exact future time, location or magnitude is unavailable.'
      : 'Custerra keeps source observations, official notices and experimental activity scores separate. Missing or incomplete evidence can leave overall risk unknown. The activity score does not estimate a hazard probability.',
    citations: [science, { name: 'Custerra · Source and risk assessment workspace', url: '/map' }],
    next: { label: 'Explore hazard evidence', to: '/map' },
  };
  if (intent.topic !== 'preparedness') return null;
  const name = hazards.find(([family]) => family === intent.hazard)?.[2];
  const guide = reference.guidance.find(item => item.hazard === name);
  return {
    title: guide ? guide.hazard + ' preparedness' : 'Emergency preparedness',
    summary: guide?.action ?? 'Choose a specific hazard to retrieve its published guidance. Follow evacuation instructions from your local authorities.',
    citations: guide ? [{ name: guide.agency, url: guide.source, at: reference.reviewedOn, timeLabel: 'Reference checked' }] : [],
    next: { label: 'Open emergency help', to: '/safety' },
  };
}

export function matchesHazard(type: string, hazard: string | null): boolean {
  if (!hazard || type === hazard) return true;
  return hazard === 'CYCLONE' && ['HURRICANE', 'TYPHOON', 'TROPICAL_CYCLONE'].includes(type);
}

function matchesIntent(type: string, intent: Intent) {
  return intent.hazards?.length ? intent.hazards.some(hazard => matchesHazard(type,hazard)) : matchesHazard(type,intent.hazard);
}

export function climateBriefing(profile: ClimateProfile): Briefing {
  const metrics = [
    [profile.temperatureChangePerDecadeC, '°C per decade', 'Temperature'],
    [profile.precipitationChangePerDecadeMm, 'mm per decade', 'Annual precipitation'],
  ] as const;
  const values = metrics.map(([value, unit, name]) => value === null
    ? name + ' fit unavailable because the reference series is incomplete.'
    : name + ' fitted change ' + value.toFixed(2) + ' ' + unit + '.');
  return {
    title: 'Historical climate profile',
    summary: 'ERA5 describes the grid center ' + profile.gridLatitude.toFixed(2) + '°, ' +
      profile.gridLongitude.toFixed(2) + '° over ' + profile.referenceStart + ' through ' + profile.referenceEnd +
      '. ' + values.join(' ') + ' The historical fits do not provide a forecast.',
    checkedAt: profile.retrievedAt,
    coverage: ['Grid spacing ' + profile.resolutionDegrees + '°. Missing days for temperature ' + profile.missingTemperatureDays
      + ' and precipitation ' + profile.missingPrecipitationDays + '.'],
    citations: [{ name: profile.source, url: profile.sourceUrl, at: profile.referenceEnd, timeLabel: 'Reference end' }],
    next: { label: 'Inspect the climate profile', to: '/insights/climate' },
  };
}

export function nearbyBriefing(data: Nearby, intent: Intent): Briefing {
  const satellite = intent.topic === 'satellite';
  const records = data.items.filter(({ event }) => satellite ? event.source === 'FIRMS' : matchesIntent(event.hazardType, intent));
  const sources = (data.providerStatuses ?? []).filter(item => !satellite || item.provider === 'FIRMS');
  return {
    title: satellite ? 'Satellite thermal detections' : 'Recent hazard reports',
    summary: satellite
      ? records.length + ' NASA FIRMS detections in the returned snapshot. These indicate detected heat, which can have causes other than wildfire. Clouds and satellite coverage can limit detection.'
      : records.length + ' matching records in the returned snapshot. A source report or detection may have a different status than an official local warning.',
    checkedAt: data.fetchedAt,
    coverage: sources.map(item => (providerNames[item.provider] ?? item.provider) + ' · ' + displayLabel(item.coverageStatus)),
    citations: data.sources.filter(item => !satellite || item.id === 'FIRMS')
      .map(item => ({ name: item.attribution, url: item.documentationUrl }))
      .concat(satellite ? [firms] : []),
    records: records.slice(0, 5).map(({ event, distanceKm }) => ({
      title: event.title, detail: distanceKm.toFixed(1) + ' km from the search location',
      source: { name: providerNames[event.source] ?? event.source, url: event.sourceUrl,
        at: event.observedAt ?? event.startedAt, timeLabel: event.observedAt ? 'Observed' : 'Source time' },
    })),
    next: satellite ? { label: 'Compare NASA imagery', to: '/satellite' } : { label: 'Open hazard map', to: '/map' },
  };
}

export function warningBriefing(data: Bulletin, area: string, now: number, hazard: string | null = null, requestedHazards?: string[]): Briefing {
  const name = officialAreas.find(([code]) => code === area)?.[1] ?? 'Selected area';
  const source = area === 'INDIA' ? providerNames.SACHET : providerNames.NWS;
  const fresh = isFreshBulletin(data, area, now);
  const selected = requestedHazards ?? (hazard ? [hazard] : []);
  const patterns = hazards.filter(([family]) => selected.includes(family)).map(([,pattern]) => pattern);
  const records = fresh ? data.warnings.filter(warning => Date.parse(warning.expiresAt) > now
    && (!patterns.length || patterns.some(pattern => pattern.test(warning.title)))) : [];
  return {
    title: 'Official warning notices',
    checkedAt: data.retrievedAt ?? undefined,
    summary: !fresh ? 'No recent bulletin could be retrieved for ' + name + '. Check the issuing authority directly.'
      : records.length + ' matching unexpired notices for ' + name + ' at retrieval. Coverage is limited to the selected feed. Check the issuing authority for current instructions.',
    coverage: data.truncated ? ['Provider returned a limited selection of notices.'] : undefined,
    citations: [{ name: source, url: data.sourceUrl }],
    records: records.slice(0, 5).map(warning => ({
      title: warning.title, detail: warning.area, instruction: warning.instruction,
      expiresAt: warning.expiresAt, language: warning.language,
      source: { name: warning.authority || source, url: warning.sourceUrl, at: warning.issuedAt, timeLabel: 'Issued' },
    })),
    next: { label: 'Check official alerts', to: '/safety' },
  };
}

export function historyBriefing(data: ArchivedReports, intent: Intent): Briefing {
  const records = data.records.filter(record => matchesIntent(record.hazardType, intent));
  return {
    title: 'Historical source records',
    summary: records.length + ' matching records from ' + data.from + ' through ' + data.through + ' (UTC). The archives contain reported events and historical notices. Their coverage varies by provider and date.',
    checkedAt: data.retrievedAt,
    citations: [],
    coverage: data.sources.map(source => (providerNames[source.name] ?? source.name) + ' · ' + displayLabel(source.coverage)),
    records: records.slice(-5).reverse().map(record => ({
      title: record.title, detail: record.areaDescription,
      source: { name: record.authority || providerNames[record.source] || record.source, url: record.sourceUrl,
        at: record.updatedAt, timeLabel: 'Source observation or update' },
    })),
    next: { label: 'Open historical reports', to: '/history/events' },
  };
}

export function travelBriefing(journey: Journey, saved: SavedAreas, ownerId: string): Briefing {
  const assessment = saved.assessment;
  const linked = { label: 'Open saved journeys', to: '/journeys' };
  return {
    title: 'Saved journey evidence',
    summary: assessment
      ? journey.name + ' has ' + assessment.items.length + ' saved route matches. Overall travel risk is unknown. Verify current instructions and road conditions before travel.'
      : 'A saved source-area assessment is unavailable for ' + journey.name + '. Open the journey to review its current evidence.',
    checkedAt: assessment?.assessedAt,
    citations: [],
    coverage: assessment?.sources.map(source => (providerNames[source.source] ?? source.source) + ' · ' + displayLabel(source.coverageStatus)),
    records: assessment?.items.slice(0, 5).map(({ event, spatial }) => ({
      title: event.title,
      detail: spatial.intersects === true ? 'Intersects a reported source area' : 'Proximity evidence',
      source: { name: event.authority || providerNames[event.source] || event.source, url: event.sourceUrl,
        at: event.issuedAt, timeLabel: 'Source issue time' },
    })),
    next: linked,
    ownerId,
  };
}

export function warningInstructionVisible(expiresAt: string, checkedAt: string | undefined, now: number): boolean {
  if (!checkedAt) return false;
  const age = now - Date.parse(checkedAt);
  return age >= -30000 && age < 120000 && Date.parse(expiresAt) > now;
}
