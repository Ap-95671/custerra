import type { RouteExposure } from '../../types/intelligence';

const officialSources = new Set(['NWS', 'SACHET']);
const officialTypes = new Set(['OFFICIAL_WARNING', 'OFFICIAL_WATCH', 'OFFICIAL_ADVISORY']);
const maxAssessmentSpreadMs = 30_000;
const maxSnapshotAgeMs = 120_000;

function includedSources(exposure: RouteExposure) {
  return exposure.sources.filter(source => officialSources.has(source.source))
    .sort((left, right) => left.source.localeCompare(right.source));
}

function sourceIsCurrent(source: RouteExposure['sources'][number], asOf: number) {
  return source.retrievedAt !== null && ['COMPLETE', 'PARTIAL'].includes(source.coverageStatus)
    && Date.parse(source.retrievedAt) <= asOf && Date.parse(source.retrievedAt) >= asOf - maxSnapshotAgeMs;
}

function currentOfficialAreas(exposure: RouteExposure, asOf: number) {
  const currentSources = new Set(includedSources(exposure)
    .filter(source => sourceIsCurrent(source, asOf)).map(source => source.source));
  return exposure.items.filter(({ event, state }) =>
    currentSources.has(event.source) && officialTypes.has(event.informationType)
    && (event.geometry?.type === 'Polygon' || event.geometry?.type === 'MultiPolygon')
    && (state === 'CURRENT' || state === 'UPCOMING')
    && Date.parse(event.issuedAt) <= asOf
    && (!event.effectiveAt || Date.parse(event.effectiveAt) <= asOf)
    && (!event.expiresAt || Date.parse(event.expiresAt) > asOf));
}

function hasFullComparableEvidence(exposure: RouteExposure, asOf: number) {
  const sources = includedSources(exposure);
  return !exposure.truncated && sources.length > 0
    && sources.every(source => sourceIsCurrent(source, asOf)
      && !source.limitations.some(note => note === 'PAGE_LIMIT_OR_PAGINATION: true' || /^REJECTED_ITEMS: [1-9]/.test(note)))
    && currentOfficialAreas(exposure, asOf).every(item => item.event.expiresAt && item.spatial.intersects !== null);
}

export function routeReportCount(exposure: RouteExposure, asOf = Date.parse(exposure.assessedAt)) {
  const matching = currentOfficialAreas(exposure, asOf)
    .filter(item => item.spatial.intersects && item.event.expiresAt)
    .map(item => item.event.source + ':' + item.event.id);
  return {
    count: new Set(matching).size,
    available: includedSources(exposure).some(source => sourceIsCurrent(source, asOf)),
    partial: !hasFullComparableEvidence(exposure, asOf),
  };
}

export function compareRouteReports(exposures: (RouteExposure | null)[]) {
  const providerOrder = exposures.map((_, index) => index);
  const assessed = exposures.filter((exposure): exposure is RouteExposure => exposure !== null);
  if (assessed.length < 2 || assessed.length !== exposures.length) return { order: providerOrder, comparableAt: null };
  const timestamps = assessed.map(exposure => Date.parse(exposure.assessedAt));
  const asOf = Math.max(...timestamps);
  if (asOf - Math.min(...timestamps) > maxAssessmentSpreadMs
      || !assessed.every(exposure => hasFullComparableEvidence(exposure, asOf))) {
    return { order: providerOrder, comparableAt: null };
  }
  const snapshotKey = (exposure: RouteExposure) => JSON.stringify(includedSources(exposure)
    .map(source => [source.source, source.retrievedAt, source.coverageStatus, source.limitations]));
  const reference = snapshotKey(assessed[0]);
  if (!assessed.every(exposure => snapshotKey(exposure) === reference)) return { order: providerOrder, comparableAt: null };
  const counts = assessed.map(exposure => routeReportCount(exposure, asOf).count);
  return { order: providerOrder.sort((left, right) => counts[left] - counts[right]), comparableAt: asOf };
}

export function mostRecentRouteExposure(first: RouteExposure | null, second: RouteExposure | null) {
  if (!first || !second) return first ?? second;
  return Date.parse(first.assessedAt) >= Date.parse(second.assessedAt) ? first : second;
}
