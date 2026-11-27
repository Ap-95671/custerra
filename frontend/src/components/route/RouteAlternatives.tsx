'use client';

import { useEffect, useRef, useState } from 'react';
import { api } from '../../lib/api/journeyApi';
import { formatTimestamp } from '../../lib/utils/dateUtils';
import { compareRouteReports, routeReportCount } from '../../lib/utils/routeComparison';
import { routeExposureSchema, type RouteExposure } from '../../types/intelligence';
import type { PlannedRoute } from '../../types/planning';

export type AlternativeEvidence = ReadonlyMap<string, RouteExposure>;

export default function RouteAlternatives({
  routes, selected, onSelect, onEvidence,
}: {
  routes: PlannedRoute[];
  selected: string;
  onSelect: (route: PlannedRoute) => void;
  onEvidence: (evidence: AlternativeEvidence) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [exposures, setExposures] = useState<(RouteExposure | null)[] | null>(null);
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => active.current?.abort(), []);

  async function checkAlternatives() {
    active.current?.abort();
    const controller = new AbortController();
    active.current = controller;
    setBusy(true);
    setExposures(null);
    onEvidence(new Map());
    const results = await Promise.allSettled(routes.map(route =>
      api('intelligence/route', routeExposureSchema, 'POST', { geometry: route.geometry }, controller.signal)));
    if (controller.signal.aborted) return;
    const outcomes = results.map(response => response.status === 'fulfilled' ? response.value : null);
    const evidence = new Map<string, RouteExposure>();
    outcomes.forEach((outcome, index) => {
      if (outcome) evidence.set(routes[index].geometry, outcome);
    });
    setExposures(outcomes);
    onEvidence(evidence);
    setBusy(false);
  }

  const comparison = exposures ? compareRouteReports(exposures) : null;
  const order = comparison?.order ?? routes.map((_, index) => index);
  const comparableAt = comparison?.comparableAt;

  return <section aria-label="Provider route alternatives">
    <p>Provider returned {routes.length} route(s).</p>
    {routes.length > 1 && <div>
      <button type="button" disabled={busy} onClick={() => void checkAlternatives()}>
        {busy ? 'Checking official alert areas…' : 'Compare official alert areas'}
      </button>
      <p>Counts cover current official alert polygons crossed by each route. Area data and road conditions can be incomplete.</p>
    </div>}
    {exposures && <p role="status">{comparableAt == null
      ? 'Showing provider order. Comparable official alert evidence was unavailable for one or more routes.'
      : 'Ordered by fewer intersecting official alert areas first. Compared at ' + formatTimestamp(new Date(comparableAt).toISOString()) + '.'}</p>}
    <div className="route-alternatives">
      {order.map(index => {
        const route = routes[index];
        const exposure = exposures?.[index];
        const reports = exposure ? routeReportCount(exposure, comparableAt ?? undefined) : null;
        let evidence = '';
        if (exposures) {
          if (!reports?.available) evidence = 'Official alert evidence unavailable';
          else if (reports.partial && reports.count === 0) evidence = 'Incomplete check · no mapped intersections returned';
          else evidence = (reports.partial ? 'At least ' : '') + reports.count + ' current official alert area' + (reports.count === 1 ? '' : 's');
          if (reports?.available && comparableAt == null && exposure) evidence += ' · Checked ' + formatTimestamp(exposure.assessedAt);
        }
        return <button key={route.geometry} type="button" aria-pressed={selected === route.geometry} onClick={() => onSelect(route)}>
          Route {index + 1} · {route.distanceKm.toFixed(1)} km · {Math.round(route.durationSeconds / 60)} min
          <br/><small>{evidence || (route.assessment
            ? route.assessment.matches.length + ' retrieved earthquake reports nearby'
            : 'Earthquake evidence unavailable')}</small>
        </button>;
      })}
    </div>
  </section>;
}
