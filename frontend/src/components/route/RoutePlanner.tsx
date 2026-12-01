"use client";
import { useLocale } from '../../lib/i18n/locale';
import { formatTimestamp } from '../../lib/utils/dateUtils';
import { displayLabel } from '../../lib/utils/displayLabels';
import { useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import PlaceSearch from './PlaceSearch';
import AreaExposurePanel from './AreaExposurePanel';
import RouteAlternatives, { type AlternativeEvidence } from './RouteAlternatives';
import RouteTimingPanel from './RouteTimingPanel';
import RoadClosuresPanel from './RoadClosuresPanel';
import Link from 'next/link';
import WildfirePerimetersPanel from './WildfirePerimetersPanel';
import type { RouteExposure } from '../../types/intelligence';
import { useSession } from '../auth/SessionProvider';
import { useRouteDraft } from '../layout/NavigationDrafts';
import { journeySchema, type Journey } from '../../types/journey';
import { api } from '../../lib/api/journeyApi';
import { plannedRouteSchema, alternativesSchema, type PlannedRoute } from '../../types/planning';
import { safeSourceUrl } from '../../types/hazard';
import { mostRecentRouteExposure } from '../../lib/utils/routeComparison';
const RouteMap = dynamic(() => import('./RouteMap'), { ssr: false, loading: () => <p>Loading route map…</p> });
export default function RoutePlanner({ onSaved }: { onSaved?: (journey: Journey) => void }) {
  const { t } = useLocale();
  const session = useSession();
  const [draft, setDraft] = useRouteDraft();
  const { origin: { place: origin }, destination: { place: destination }, corridor, days, magnitude } = draft;
  const [saving, setSaving] = useState(false), [saved, setSaved] = useState(false);
  const [result, setResult] = useState<PlannedRoute | null>(null), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const [alternatives,setAlternatives]=useState<PlannedRoute[]>([]);const [areaExposure,setAreaExposure]=useState<RouteExposure|null>(null);
  const [comparisonEvidence, setComparisonEvidence] = useState<AlternativeEvidence>(new Map());
  const [selectedSegment,setSelectedSegment]=useState<number|null>(null);
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => active.current?.abort(), []);
  function invalidate() { active.current?.abort(); setBusy(false); setResult(null); setError(''); setSaved(false); setSelectedSegment(null);setAlternatives([]);setAreaExposure(null);setComparisonEvidence(new Map()); }
  function editDraft(update: Partial<typeof draft>) {
    invalidate();
    setDraft(previous => ({ ...previous, ...update }));
  }
  async function analyze(compare=false) {
    if (!origin || !destination) return;
    active.current?.abort(); const controller = new AbortController(); active.current = controller;
    setBusy(true); setResult(null); setError(''); setSaved(false); setSelectedSegment(null); setComparisonEvidence(new Map());
    try {
      const payload={ origin: origin.location, destination: destination.location, mode: 'DRIVING', corridorKm: Number(corridor), days: Number(days), minMagnitude: Number(magnitude) };
      if(compare){
        const data=await api('routes/alternatives',alternativesSchema,'POST',payload,controller.signal);
        if(!controller.signal.aborted){
          const distinct = data.routes.filter((route, index) =>
            index === data.routes.findIndex(candidate => candidate.geometry === route.geometry));
          setAlternatives(distinct);setResult(distinct[0]);setAreaExposure(null);
        }
      }
      else{const data=await api('routes/plan',plannedRouteSchema,'POST',payload,controller.signal);if(!controller.signal.aborted){setResult(data);setAlternatives([]);setAreaExposure(null);}}

    } catch (e) { if (!controller.signal.aborted) setError(e instanceof Error ? e.message : 'Route planning failed.'); }
    finally { if (!controller.signal.aborted) setBusy(false); }
  }
  async function save() {
    if (!result || !origin || !destination || saving) return;
    setSaving(true); setError('');
    try {
      const journey = await api('journeys/generated', journeySchema, 'POST', {
        name: `${origin.name} to ${destination.name}`.slice(0, 120), originName: origin.name.slice(0,120), destinationName: destination.name.slice(0,120),
        geometry: result.geometry, corridorKm: Number(corridor), days: Number(days), minMagnitude: Number(magnitude),
      });
      setSaved(true); onSaved?.(journey);
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not save journey.'); }
    finally { setSaving(false); }
  }
  function selectAlternative(route: PlannedRoute) {
    if (result?.geometry === route.geometry) return;
    setResult(route);setSelectedSegment(null);setAreaExposure(null);setSaved(false);
  }
  const comparedArea = result ? comparisonEvidence.get(result.geometry) ?? null : null;
  const selectedArea = mostRecentRouteExposure(areaExposure, comparedArea);
  return <section className="feature-card route-planner" aria-label="Driving route planner"><div className="planner-layout"><div className="planner-controls"><h2>Driving route</h2><p>Search for a town or city, then choose the matching place. Provider routes may snap endpoints to nearby roads. Routes up to 900 km are supported.</p>
    <div className="feature-fields"><PlaceSearch label="From" draft={draft.origin} onDraftChange={place => editDraft({ origin: place })} /><PlaceSearch label="To" draft={draft.destination} onDraftChange={place => editDraft({ destination: place })} /></div>
    <form onSubmit={e => { e.preventDefault(); void analyze(); }}><div className="feature-fields">
      
      <label>{t("Route corridor · km")}<input type="number" min="1" max="100" required value={corridor} onChange={e => editDraft({ corridor: e.target.value })} /></label>
      <label>{t("Route lookback · days")}<input type="number" min="1" max="30" required value={days} onChange={e => editDraft({ days: e.target.value })} /></label>
      <label>{t("Route minimum magnitude")}<input type="number" min="0" max="10" step="0.1" required value={magnitude} onChange={e => editDraft({ magnitude: e.target.value })} /></label>
    </div><button disabled={busy || !origin || !destination}>{t("Analyze route")}</button><button type="button" disabled={busy||!origin||!destination} onClick={()=>void analyze(true)}>{t("Compare provider routes")}</button></form>
    {busy && <p role="status">Retrieving the driving route and earthquake evidence…</p>}{error && <p role="alert">{error}</p>}
    </div>{!result && <div className="planner-empty"><h3>No route selected</h3><p>Choose a start and destination to see a driving route and nearby earthquake reports.</p></div>}
    {result && <section className="planner-result" aria-label="Driving route result"><h3>{result.distanceKm.toFixed(1)} km driving route</h3><p>Estimated duration: {Math.round(result.durationSeconds / 60)} minutes · retrieved {formatTimestamp(result.retrievedAt)}</p>
      {alternatives.length>0 && <RouteAlternatives routes={alternatives} selected={result.geometry}
        onSelect={selectAlternative} onEvidence={setComparisonEvidence}/>}
      <RouteMap route={result} areaExposure={selectedArea} selectedSegment={selectedSegment} onSelectSegment={setSelectedSegment}/>{selectedSegment!==null && <p role="status">Inspecting original segment {selectedSegment+1}. Proximity does not establish physical impact.</p>}
      <p>Route: <a href={safeSourceUrl(result.source.documentationUrl)}>{result.source.attribution}</a> · <a href={safeSourceUrl(result.source.licensingUrl)}>Provider terms</a> · <a href="https://www.openstreetmap.org/fixthemap">Fix the map</a></p>
      {result.assessmentError && <p role="alert">Hazard evidence unavailable ({displayLabel(result.assessmentError)}). You can still view the route. Run Analyze route again to check nearby reports.</p>}
      {result.assessment && <><h3>Earthquake reports near the route</h3><p>{result.assessment.explanation}</p>{result.assessment.truncated && <p role="status">Incomplete source coverage; matching events may be missing.</p>}
        {result.assessment.matches.length === 0 && <p>No earthquake reports matched the distance, date and magnitude filters in the retrieved data.</p>}
        <p>Checked {formatTimestamp(result.assessment.assessedAt)}</p><ul>{result.assessment.matches.map(match => <li key={`${match.event.source}:${match.event.externalId}`}><button type="button" aria-pressed={selectedSegment===match.segmentIndex} onClick={()=>setSelectedSegment(match.segmentIndex)}>Inspect segment {match.segmentIndex+1}</button> <a href={safeSourceUrl(match.event.sourceUrl)}>{match.event.title}</a> · {match.distanceKm.toFixed(1)} km from segment {match.segmentIndex + 1} · {formatTimestamp(match.event.startedAt)}</li>)}</ul>
        {result.assessment.sources.map(source => <p key={source.id}>Evidence: <a href={safeSourceUrl(source.documentationUrl)}>{source.attribution}</a></p>)}</>}
      {session.user ? <button disabled={saving || saved} onClick={() => void save()}>{saving ? 'Saving journey…' : saved ? 'Journey saved' : 'Save Journey'}</button> : <p><a href="/login">{t("Sign in")}</a> to save and monitor this route.</p>}
      {saved && <p role="status">Journey saved. You can start it in Saved journeys. Location sharing is optional.</p>}
      <AreaExposurePanel key={`areas:${result.geometry}`} geometry={result.geometry} comparedArea={comparedArea}
        onChange={setAreaExposure} onSelectSegment={setSelectedSegment}/>
      {selectedArea && <RouteTimingPanel exposure={selectedArea} duration={result.durationSeconds} />}
      <RoadClosuresPanel key={`closures:${result.geometry}`} route={{ geometry: result.geometry }} onSelectSegment={setSelectedSegment}/>
      <p><Link href="/history/floods">{t('Assess a timed route against archived flood footprints')}</Link></p>
      <WildfirePerimetersPanel key={`wildfire:${result.geometry}`} route={{ geometry: result.geometry }} onSelectSegment={setSelectedSegment}/>
      <ul>{result.limitations.map(note => <li key={note}>{displayLabel(note)}</li>)}</ul>
    </section>}
  </div></section>;
}
