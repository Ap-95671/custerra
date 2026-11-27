import { coverageLabel, displayLabel, fieldLabel, providerNote, reportedLabel } from '../../lib/utils/displayLabels';
import { safeSourceUrl, type Nearby } from '../../types/hazard';
import type { Result } from '../../hooks/useLocationAssessment';
import { formatTimestamp as time } from '../../lib/utils/dateUtils';
import { hazardLayers, eventLayer, informationLabel } from '../../lib/maps/hazardLayers';
import { useState } from 'react';
export default function DisasterList({ hazards, hasQuery, selected, onSelect, onRetry }: {
  hazards: Result<Nearby>; hasQuery: boolean; selected: string | null; onSelect: (id: string) => void; onRetry: () => void;
}) {
  const items = hazards.data?.items ?? [];
  const [limit,setLimit]=useState(50);
  const unavailable = hazards.data?.coverageStatus === 'UNAVAILABLE';
  return <section className="events-section" id="nearby-hazards"><div className="section-heading"><div><h2>Nearby hazards {hazards.data && !unavailable && <span className="count">{items.length}</span>}</h2></div>{hazards.data && <span className="timestamp">Retrieved {time(hazards.data.fetchedAt)}</span>}</div>
    {hazards.loading && <p className="loading" role="status">Retrieving hazard evidence…</p>}
    {hazards.error && <div className="error" role="alert">{hazards.error}<button onClick={onRetry}>Retry observations</button></div>}
    {!hasQuery && <div className="empty">Choose a location on the map or search by name to see nearby reports.</div>}
    {hazards.data && <div className="provider-coverage" aria-label="Provider coverage">
      <strong>Selected source coverage: {coverageLabel(hazards.data.coverageStatus)}</strong>
      <p>Coverage refers to the sources checked. Reports show nearby points and may miss other hazards.</p>
      {hazards.data.providerStatuses?.map(status => <details key={status.provider} open={status.coverageStatus !== 'COMPLETE'}>
        <summary>{status.provider}: {coverageLabel(status.coverageStatus)}</summary>
        {status.freshness === 'STALE' && <p>Source data may be out of date.</p>}
        <p>{status.retrievedAt ? `Retrieved ${time(status.retrievedAt)}` : 'No successful retrieval for this query.'}</p>
        <ul>{status.limitations.map(note => <li key={note}>{providerNote(note)}</li>)}</ul>
      </details>)}
      {unavailable && <p role="alert">Hazard data is unavailable. No assessment of hazard absence can be made.</p>}
      {hazards.data.providerStatuses?.some(s => s.coverageStatus === 'UNAVAILABLE') && <button onClick={onRetry}>Retry observations</button>}
    </div>}
    {hazards.data && !unavailable && items.length === 0 && <div className="empty">No matching hazards in the retrieved evidence.<span>This does not establish safety or rule out other hazards.</span></div>}
    {hazards.data?.truncated && <p className="notice">Source results were truncated. More events may exist; the retrieved events are not necessarily the nearest. Check provider coverage details.</p>}
    <div className="event-grid">{items.slice(0,limit).map(item => {
      const e = item.event;
      const severity = reportedLabel(e.severity), confidence = reportedLabel(e.confidence);
      const id = `${e.source}:${e.externalId}`; const layer = hazardLayers[eventLayer(e)];
      return <article className={`event-card ${selected === id ? 'selected' : ''}`} key={id}>
        <div className="hazard-record"><div><div className="section-heading"><span className="magnitude" style={{ color: layer.color }}>{layer.symbol} {e.hazardType === 'EARTHQUAKE' && e.measurements.magnitude !== undefined ? `M ${e.measurements.magnitude.toFixed(1)}` : e.source === 'FIRMS' ? 'Thermal anomaly' : displayLabel(e.hazardType)}</span><span className="tag">{informationLabel(e.informationType)}</span></div>
        <button className="event-title" onClick={() => onSelect(id)}>{e.title}</button>
        {e.source === 'FIRMS' && <p>Heat detection with no confirmed wildfire.</p>}<p>{item.distanceKm.toFixed(1)} km away · {time(e.startedAt)}</p></div>
        <div className="event-meta">{severity && <div>Source severity: {severity}</div>}{confidence && <div>Confidence: {confidence}</div>}<a href={safeSourceUrl(e.sourceUrl)} target="_blank" rel="noreferrer">{e.source} source</a></div></div>
        <details><summary>Source details and measurements</summary><dl className="provenance">
          {(!severity || !confidence) && <div><dt>{!severity && !confidence ? 'Severity and confidence' : !severity ? 'Source severity' : 'Source confidence'}</dt><dd>Not specified by source</dd></div>}
          <dt>Source event ID</dt><dd>{e.externalId}</dd>
          <dt>Observed / event start</dt><dd>{time(e.observedAt ?? e.startedAt)}</dd>
          <dt>Source updated</dt><dd>{e.sourceUpdatedAt ? time(e.sourceUpdatedAt) : 'Not supplied'}</dd>
          <dt>Retrieved</dt><dd>{time(e.retrievedAt ?? hazards.data!.fetchedAt)}</dd>
          {Object.entries(e.attributes ?? {}).map(([key, value]) => <div key={key}><dt>{fieldLabel(key)}</dt><dd>{value}</dd></div>)}
          {Object.entries(e.measurements).map(([key, value]) => <div key={key}><dt>{fieldLabel(key)}</dt><dd>{value}</dd></div>)}
        </dl></details>
      </article>;
    })}</div>
    {items.length>limit && <div className="feature-actions"><button onClick={()=>setLimit(limit+50)}>Show more evidence</button><span className="timestamp">Showing {limit} of {items.length} reports.</span></div>}
    {hazards.data && <div className="source-attribution">{hazards.data.sources.map(source => <p key={source.id}><a href={safeSourceUrl(source.documentationUrl)} target="_blank" rel="noreferrer">{source.attribution}</a> · <a href={safeSourceUrl(source.licensingUrl)} target="_blank" rel="noreferrer">Terms and attribution</a><br/>{source.refreshPolicy}</p>)}</div>}
  </section>;
}
