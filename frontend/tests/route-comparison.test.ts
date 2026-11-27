import { describe, expect, test } from 'vitest';
import { areas, at } from '../e2e/intelligenceFixture';
import { compareRouteReports, routeReportCount } from '../src/lib/utils/routeComparison';
import { routeExposureSchema, type RouteExposure } from '../src/types/intelligence';

const base = routeExposureSchema.parse(areas);
const noMatches = { ...base, items: [] };
const boundary = base.items[0];

describe('comparison by reported official area intersections', () => {
  test('deduplicates source alert identifiers, omits curated events and keeps ties in provider order', () => {
    const repeats = { ...base, items: [boundary, boundary, {
      ...boundary, event: { ...boundary.event, source: 'EONET' as const },
    }] };
    expect(routeReportCount(repeats)).toEqual({ count: 1, available: true, partial: false });
    expect(compareRouteReports([repeats, noMatches, noMatches])).toEqual({
      order: [1, 2, 0], comparableAt: Date.parse(at),
    });
  });

  test('uses the same assessment clock to exclude expiring and include effective alerts', () => {
    const later = '2026-11-04T01:00:10Z';
    const changes = { ...base, items: [
      { ...boundary, event: { ...boundary.event, expiresAt: later } },
      { ...boundary, state: 'UPCOMING', event: { ...boundary.event, id: 'scheduled', effectiveAt: later } },
      { ...boundary, state: 'SUPERSEDED', event: { ...boundary.event, id: 'superseded' } },
    ] };
    expect(routeReportCount(changes, Date.parse(later)).count).toBe(1);
    expect(compareRouteReports([changes, { ...noMatches, assessedAt: later }])).toEqual({
      order: [1, 0], comparableAt: Date.parse(later),
    });
  });

  test('retains provider order when any route is missing work or uses another snapshot', () => {
    const unavailable: RouteExposure[] = [
      { ...noMatches, truncated: true },
      { ...noMatches, assessedAt: '2026-11-04T01:00:31Z' },
      { ...noMatches, sources: [{ ...base.sources[0], retrievedAt: '2026-11-04T00:59:59Z' }] },
      { ...noMatches, sources: [{ ...base.sources[0], limitations: ['PAGE_LIMIT_OR_PAGINATION: true'] }] },
      { ...noMatches, items: [{ ...boundary, spatial: { ...boundary.spatial, intersects: null } }] },
    ];
    for (const route of [...unavailable, null]) {
      expect(compareRouteReports([base, route])).toEqual({ order: [0, 1], comparableAt: null });
    }
    const stale = { ...base, assessedAt: '2026-11-04T01:02:01Z' };
    expect(routeReportCount(stale)).toEqual({ count: 0, available: false, partial: true });
  });
});
