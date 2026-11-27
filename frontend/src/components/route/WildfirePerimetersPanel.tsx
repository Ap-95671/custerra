'use client';

import { useEffect, useRef, useState } from 'react';
import { api } from '../../lib/api/journeyApi';
import { formatTimestamp } from '../../lib/utils/dateUtils';
import { safeSourceUrl } from '../../types/hazard';
import { wildfireCoverageMessage, wildfireRouteSchema, wildfireSource, type WildfireRouteReport } from '../../types/wildfire';
import type { Journey } from '../../types/journey';
import WildfireCoverageDetails from '../map/WildfireCoverageDetails';

export default function WildfirePerimetersPanel({ route, onSelectSegment }: {
  route: { geometry: string } | { points: Journey['route']['points'] }; onSelectSegment: (index: number) => void;
}) {
  const [report, setReport] = useState<WildfireRouteReport | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => active.current?.abort(), []);

  async function check() {
    const request = new AbortController();
    active.current = request;
    setBusy(true);
    setFailed(false);
    setReport(null);
    try {
      const response = await api('intelligence/wildfire-perimeters/route', wildfireRouteSchema, 'POST', route, request.signal);
      if (!request.signal.aborted) setReport(response);
    } catch {
      if (!request.signal.aborted) setFailed(true);
    } finally {
      if (!request.signal.aborted) setBusy(false);
    }
  }

  return <section className="feature-card" aria-label="Wildfire perimeters along the route">
    <h3>U.S. wildfire perimeter intersections</h3>
    <p>Checks the driving line against available NIFC wildfire perimeters. Use official local advisories for closures and evacuation instructions.</p>
    <div className="feature-actions">
      <button type="button" disabled={busy} onClick={() => void check()}>Check wildfire perimeters</button>
      <a className="button" href={safeSourceUrl(report?.sourceUrl ?? wildfireSource)} target="_blank" rel="noreferrer">Open NIFC perimeter source</a>
    </div>
    {busy && <p role="status">Checking published wildfire perimeters…</p>}
    {failed && <p role="alert">The wildfire perimeter check failed. Try again or open the source.</p>}
    {report && <>
      <p role="status">{wildfireCoverageMessage[report.coverage]}</p>
      {report.retrievedAt && <p>Snapshot retrieved {formatTimestamp(report.retrievedAt)}.</p>}
      {(report.truncated || report.rejected > 0) && <p>Some source geometries were unavailable for this check.</p>}
      <WildfireCoverageDetails report={report} />
      {report.coverage !== 'UNAVAILABLE' && report.items.length === 0 && <p>No intersection was found among the checked perimeters.</p>}
      {report.items.length > 0 && <ul>{report.items.map(({ incident, spatial }) => <li key={incident.id}>
        <strong>{incident.name}</strong> · {spatial.lengthWithinKm === 0 ? 'boundary touch' : `${spatial.lengthWithinKm.toFixed(2)} km of route inside the mapped perimeter`}
        <div>{incident.mappedAt ? `Mapped ${formatTimestamp(incident.mappedAt)}` : 'Mapping date unavailable'}
          {incident.sourceUpdatedAt && ` · source updated ${formatTimestamp(incident.sourceUpdatedAt)}`}.</div>
        <button type="button" onClick={() => onSelectSegment(spatial.segmentIndices[0])}>Inspect first matching segment {spatial.segmentIndices[0] + 1}</button>
      </li>)}</ul>}
    </>}
  </section>;
}
