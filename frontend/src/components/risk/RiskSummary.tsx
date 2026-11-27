import { coverageLabel, displayLabel, reportedLabel } from '../../lib/utils/displayLabels';
import { safeSourceUrl, type Nearby, type Risk } from '../../types/hazard';
import type { Result } from '../../hooks/useLocationAssessment';
import { formatTimestamp as time } from '../../lib/utils/dateUtils';

type Indicator = Risk['hazards'][number];

function missingIndicatorReason(indicator: Indicator) {
  const limits = indicator.limitations;
  if (limits.includes('TRUNCATED_SOURCE_RESULTS')) return 'The source reached its result limit, so there’s no activity score for this search.';
  if (limits.includes('INCOMPLETE_SOURCE_QUERY') || limits.includes('INCOMPLETE_FIRMS_QUERY')) {
    return 'The reporting source returned incomplete data. Try again or check source coverage.';
  }
  if (limits.includes('LOW_OR_UNKNOWN_DETECTION_CONFIDENCE')) return 'Some detections lack the confidence required for this indicator.';
  if (limits.includes('MISSING_OR_INVALID_MAGNITUDE') || limits.includes('INVALID_EVIDENCE')) {
    return 'Some observations are missing measurements needed to calculate this indicator.';
  }
  if (limits.includes('NO_SCORABLE_OBSERVATIONS')) return 'No eligible observations in this area and time window. Try expanding the radius or date range.';
  return 'There isn’t enough usable data to calculate this indicator.';
}

function ActivityIndicator({ indicator, assessedAt }: { indicator: Indicator; assessedAt: string }) {
  const isEarthquake = indicator.hazardType === 'EARTHQUAKE';
  const confidence = reportedLabel(indicator.confidence);

  return <section className="activity">
    <div className="section-heading">
      <h3>{isEarthquake ? 'Earthquake activity' : indicator.hazardType === 'WILDFIRE' ? 'Thermal detection proximity' : displayLabel(indicator.hazardType)}</h3>
      <span className="tag">Experimental</span>
    </div>
    {indicator.score === null ? <p>{missingIndicatorReason(indicator)}</p> : <>
      <div className="score hazard-score"><strong>{indicator.score}<small>/100</small></strong><span>{reportedLabel(indicator.riskLevel)}{confidence && <small>Confidence: {confidence}</small>}</span></div>
      <p>{indicator.explanation}</p>
    </>}
    {indicator.factors.length > 0 && <details>
      <summary>Observations used ({indicator.factors.length})</summary>
      <p>{isEarthquake ? 'Contributions reflect magnitude, distance and how recently each earthquake occurred.' : 'Contributions reflect distance and how recently each detection occurred.'} The highest contribution determines the indicator.</p>
      <ul className="factors">{indicator.factors.map(factor => <li key={`${factor.source}:${factor.externalId}`}>
        <a href={safeSourceUrl(factor.sourceUrl)} target="_blank" rel="noreferrer">{factor.source} report</a>
        <span>{factor.magnitude !== null && `M ${factor.magnitude} · `}{factor.distanceKm.toFixed(1)} km · {factor.ageHours.toFixed(1)} h ago</span>
        {factor.contribution !== null && <span>Contribution: {factor.contribution}</span>}
      </li>)}</ul>
    </details>}
    {indicator.environmentalContext?.map(factor => <p key={factor.code}>{factor.source === 'OPEN_METEO' ? 'Open-Meteo' : factor.source} modeled wind: {factor.value} {factor.unit} · valid {time(factor.validAt)}. {factor.explanation}</p>)}
    <small className="timestamp">Checked {time(assessedAt)}</small>
  </section>;
}

export default function RiskSummary({ risk, hazards, hasQuery, onRetry }: {
  risk: Result<Risk>; hazards: Result<Nearby>; hasQuery: boolean; onRetry: () => void;
}) {
  const nearby = hazards.data;
  const count = nearby?.items.length ?? 0;
  const indicators = risk.data?.hazards.filter(indicator => indicator.scope !== 'NOT_ASSESSED');

  return <section className="risk-panel" aria-label="Risk summary">
    <h2>Location overview</h2>
    {!hasQuery && <p>Choose a point on the map or search for a place to see reports nearby.</p>}
    {nearby && (count > 0 || nearby.coverageStatus !== 'UNAVAILABLE') && <div className="overall">
      <strong>{count === 0 ? 'No matching reports' : `${count} nearby ${count === 1 ? 'report' : 'reports'}`}</strong>
      <p>Source coverage: {coverageLabel(nearby.coverageStatus)}. <a href="#nearby-hazards">View reports and sources</a></p>
    </div>}
    {nearby?.coverageStatus === 'UNAVAILABLE' && <p>Nearby reports could not be retrieved. <a href="#nearby-hazards">Check sources and retry</a>.</p>}
    {hazards.error && <p><a href="#nearby-hazards">Nearby reports could not load</a>.</p>}
    {risk.loading && <p role="status" className="loading">Assessing recent activity…</p>}
    {risk.error && <div role="alert" className="error"><p>Activity indicators couldn’t load. {risk.error}</p><button onClick={onRetry}>Retry assessment</button></div>}
    {indicators?.map(indicator => <ActivityIndicator key={indicator.hazardType} indicator={indicator} assessedAt={risk.data!.assessedAt}/>)}
    {risk.data?.providerStatuses?.length ? <details>
      <summary>Activity indicator source coverage</summary>
      <ul>{risk.data.providerStatuses.map(source => <li key={source.provider}>{source.provider}: {coverageLabel(source.coverageStatus)}</li>)}</ul>
      {risk.data.weatherStatus && <p>Weather context: {coverageLabel(risk.data.weatherStatus)}</p>}
    </details> : null}
    {risk.data?.sourceResultsTruncated && <p className="notice">One or more sources reached their result limit. Affected indicators are withheld.</p>}
    {hasQuery && <p className="scope-note">Custerra doesn’t rate overall travel safety. Use these reports and follow official local guidance.</p>}
  </section>;
}
