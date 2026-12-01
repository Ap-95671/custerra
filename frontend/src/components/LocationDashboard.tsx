'use client';
import { coverageLabel, displayLabel, providerNote, reportedLabel } from '../lib/utils/displayLabels';
import { useMemo, useRef, useState, type FormEvent } from 'react';
import dynamic from 'next/dynamic';
import WeatherPanel from './weather/WeatherPanel';
import RiskSummary from './risk/RiskSummary';
import DisasterList from './disaster/DisasterList';
import PlaceSearch from './route/PlaceSearch';
import Icon from './common/Icon';
import Link from 'next/link';
import IntelligenceDetails from './map/IntelligenceDetails';
import IntelligenceList from './map/IntelligenceList';
import type { IntelligenceItem } from '../types/intelligence';
import { hazardLayers, eventLayer, informationLabel } from '../lib/maps/hazardLayers';
import { useLocationAssessment } from '../hooks/useLocationAssessment';
import { querySchema, safeSourceUrl, type Query, type HazardItem } from '../types/hazard';
import EarthControls from './map/EarthControls';
import type { GlobeImagery } from './map/EarthRenderer';
import { useLocale } from '../lib/i18n/locale';
import { useAppearance } from './layout/ProductFrame';
import { useSession } from './auth/SessionProvider';
import { globeFamilies, globeFeatures, journeyLayer, type GlobeFamily } from '../lib/maps/globe';
import type { Journey } from '../types/journey';
import type { WildfirePerimeter } from '../types/wildfire';
import { formatTimestamp } from '../lib/utils/dateUtils';
const Map = dynamic(() => import('./map/DisasterMap'), { ssr: false, loading: () => <div className="map-loading" role="status"><span>Loading world map…</span></div> });
const Earth = dynamic(() => import('./map/EarthRenderer'), { ssr: false, loading: () => <div className="map-loading" role="status">Loading 3D Earth…</div> });
const EMPTY: HazardItem[] = [];
const NO_INTELLIGENCE:IntelligenceItem[]=[];
export default function LocationDashboard() {
  const { query, hazards, risk, weather, intelligence, retryRisk, intelligenceLayers, setIntelligenceLayers, load, selected, setSelected, layers, setLayers, mapViewport, setMapViewport } = useLocationAssessment();
  const { t } = useLocale();
  const { theme } = useAppearance();
  const { user } = useSession();
  const [globe, setGlobe] = useState(false);
  const [globeFailed, setGlobeFailed] = useState(false);
  const [families, setFamilies] = useState(() => new Set<GlobeFamily>(globeFamilies));
  const [terrain, setTerrain] = useState(false);
  const [areas, setAreas] = useState(true);
  const [imagery, setImagery] = useState<{ layer: GlobeImagery; day: string }>({ layer: '', day: '' });
  const [opacity, setOpacity] = useState(0.85);
  const [wildfires, setWildfires] = useState<WildfirePerimeter[]>([]);
  const [fireFocus, setFireFocus] = useState<WildfirePerimeter | null>(null);
  const [supplement, setSupplement] = useState({ items: NO_INTELLIGENCE, historical: false, owner: user?.id });
  const [savedRoute, setSavedRoute] = useState<{ journey: Journey; owner: string }>();
  const [previousOwner, setPreviousOwner] = useState(user?.id);
  if (previousOwner !== user?.id) {
    setPreviousOwner(user?.id);
    setSavedRoute(undefined);
    setWildfires([]);
    setFireFocus(null);
    if (supplement.historical) setSupplement({ items: NO_INTELLIGENCE, historical: false, owner: user?.id });
  }
  const [latitude, setLatitude] = useState(query?.latitude.toFixed(4) ?? ''); const [longitude, setLongitude] = useState(query?.longitude.toFixed(4) ?? '');
  const [radius, setRadius] = useState(String(query?.radiusKm ?? 100)); const [days, setDays] = useState(String(query?.days ?? 7));
  const [validation, setValidation] = useState('');
  const [tab, setTab] = useState(selected ? 'evidence' : 'context');
  const [sheetOpen, setSheetOpen] = useState(true);
  const collapseInspector = useRef<HTMLButtonElement>(null);
  const searchToggle = useRef<HTMLButtonElement>(null);
  const expandInspector = useRef<HTMLButtonElement>(null);

  function toggleDesktopInspector(open: boolean) {
    setSheetOpen(open);
    requestAnimationFrame(() => (open ? collapseInspector : expandInspector).current?.focus());
  }
  const [searchOpen,setSearchOpen]=useState(false);
  function choose(next: Query) {
    if (window.matchMedia('(max-width: 760px)').matches && document.getElementById('location-controls')?.contains(document.activeElement)) searchToggle.current?.focus();
    setLatitude(next.latitude.toFixed(4)); setLongitude(next.longitude.toFixed(4)); setValidation(''); setSelected(null); setFireFocus(null); setSearchOpen(false); load(next); }
  function submit(event: FormEvent) { event.preventDefault(); const parsed = querySchema.safeParse({ latitude: Number(latitude), longitude: Number(longitude), radiusKm: Number(radius), days: Number(days) }); if (!latitude.trim() || !longitude.trim() || !parsed.success) { setValidation('Enter valid coordinates, a radius of 1–1,000 km, and a lookback of 1–30 days.'); return; } choose(parsed.data); }
  function pick(lat: number, lon: number) { const parsed = querySchema.safeParse({ latitude: lat, longitude: lon, radiusKm: Number(radius), days: Number(days) }); if (parsed.success) choose(parsed.data); else setValidation('Set a valid radius (1–1,000 km) and lookback (1–30 days) before choosing a point.'); }
  function inspect(id: string) { setSelected(id); setTab('evidence'); setSheetOpen(true); requestAnimationFrame(()=>{if(window.matchMedia('(max-width: 760px)').matches)document.getElementById('location-inspector')?.scrollIntoView({block:'nearest'});}); }
  const items = hazards.data?.items ?? EMPTY;
  const visibleItems = useMemo(() => items.filter(item => layers[eventLayer(item.event)]), [items, layers]);
  const intelligenceItems=intelligence.data?.items??NO_INTELLIGENCE;
  const visibleIntelligence=useMemo(()=>intelligenceItems.filter(item=>intelligenceLayers[item.event.source]),[intelligenceItems,intelligenceLayers]);
  const historical = globe && supplement.historical && supplement.owner === user?.id;
  const supplementalItems = !supplement.historical || historical ? supplement.items : NO_INTELLIGENCE;
  const globeItems = historical ? supplementalItems : [...visibleIntelligence, ...supplementalItems];
  const featureData = useMemo(() => globeFeatures(historical ? EMPTY : visibleItems,
    historical ? supplementalItems : [...visibleIntelligence, ...supplementalItems], families, areas),
  [historical, visibleItems, visibleIntelligence, supplementalItems, families, areas]);
  const routeData = useMemo(() => journeyLayer(savedRoute?.owner === user?.id ? savedRoute?.journey ?? null : null), [savedRoute, user?.id]);
  const selectedIntelligence=(globe ? [...globeItems, ...intelligenceItems] : intelligenceItems).find(item=>`INTELLIGENCE:${item.event.source}:${item.event.id}`===selected);
  const event = items.find(item => `${item.event.source}:${item.event.externalId}` === selected);
  return <main className="explorer-page">
    <div className="page-heading"><h1>{t('Hazard map')}</h1><div className="feature-actions">
      <button aria-pressed={globe} onClick={() => { setGlobeFailed(false); setGlobe(!globe); if (globe) {
        setSupplement({ items: NO_INTELLIGENCE, historical: false, owner: user?.id }); setWildfires([]); setFireFocus(null);
      } }}>{t(globe ? '2D map' : '3D Earth')}</button>
      <Link className="button" href="/community">{t('Community reports')}</Link></div></div>
    {globeFailed && <p role="status">{t('3D graphics are unavailable. The 2D map is active.')}</p>}
    <section className={`explore-stage ${sheetOpen ? '' : 'inspector-closed'}`} aria-label={t("Location explorer")}>
      <aside className={`explore-search ${searchOpen?'search-expanded':'search-collapsed'}`}><div className="panel-heading"><Icon name="search" size={17}/><h2>{t("Location search")}</h2></div><button ref={searchToggle} className="mobile-search-toggle" aria-expanded={searchOpen} aria-controls="location-controls location-layers" onClick={()=>setSearchOpen(!searchOpen)}>{t(searchOpen ? 'Hide search and layers' : 'Search for a place or edit layers')}</button><div id="location-controls"><details className="place-disclosure"><summary>{t("Find a town or city")}</summary><PlaceSearch label="Place" onSelect={place => { if (place) pick(place.location.latitude, place.location.longitude); }}/></details>
        <form onSubmit={submit}><div className="field-pair"><label>{t("Latitude")}<input name="latitude" type="number" step="any" min="-90" max="90" required value={latitude} onChange={e => setLatitude(e.target.value)} placeholder="32.2400"/></label><label>{t("Longitude")}<input name="longitude" type="number" step="any" min="-180" max="180" required value={longitude} onChange={e => setLongitude(e.target.value)} placeholder="77.1900"/></label></div><div className="field-pair"><label>{t("Radius (km)")}<input type="number" min="1" max="1000" step="any" required value={radius} onChange={e => setRadius(e.target.value)}/></label><label>{t("Past days")}<input type="number" min="1" max="30" required value={days} onChange={e => setDays(e.target.value)}/></label></div>{validation && <p className="error" role="alert">{validation}</p>}<button className="primary" type="submit">{t("Explore location")}</button></form>
      </div>
        <div className="presets" aria-label={t("Quick locations")}>{[['Manali', 32.24, 77.19], ['San Francisco', 37.7749, -122.4194], ['Tokyo', 35.6762, 139.6503]].map(([name, lat, lon]) => <button key={name} onClick={() => pick(Number(lat), Number(lon))}>{name}</button>)}</div>
        <details id="location-layers" className="layer-card" open><summary><Icon name="layers" size={15}/>{t("Evidence layers")}</summary>{Object.entries(hazardLayers).map(([key, layer]) => <label className="layer-toggle" key={key}><input type="checkbox" aria-label={layer.label} checked={layers[key as keyof typeof layers]} onChange={e => setLayers(previous => ({ ...previous, [key]: e.target.checked }))}/><span aria-hidden="true" style={{ color: layer.color }}>{layer.symbol}</span><span>{layer.label}</span></label>)}{(['NWS','EONET','SACHET'] as const).filter(source => source !== 'SACHET' || intelligence.data?.sources.some(provider => provider.source === source)).map(source=><label className="layer-toggle" key={source}><input type="checkbox" checked={intelligenceLayers[source]} onChange={e=>setIntelligenceLayers(previous=>({...previous,[source]:e.target.checked}))}/><span>{source==='NWS'?'U.S. weather alerts':source==='SACHET'?'India disaster alerts':'NASA event records'}</span></label>)}<p>Layers control what appears on the map.</p></details>
        {globe && <EarthControls key={user?.id ?? 'guest'} families={families} setFamilies={setFamilies} terrain={terrain} setTerrain={setTerrain}
          areas={areas} setAreas={setAreas} setImagery={setImagery} setOpacity={setOpacity} onRecords={(records, archival) => {
            setSupplement({ items: records, historical: archival, owner: user?.id });
            setSelected(null);
          }} onRoute={journey => { setSavedRoute(journey && user ? { journey, owner: user.id } : undefined); setFireFocus(null); }}
          onWildfires={setWildfires} onFireFocus={setFireFocus} />}
      </aside>
      <div className="map-frame">
        {!sheetOpen && <button ref={expandInspector} className="desktop-inspector-toggle" aria-controls="location-inspector" aria-expanded={false} onClick={() => toggleDesktopInspector(true)}><Icon name="layers" size={16}/> {t("Show evidence panel")}</button>}
        {globe ? <Earth initial={mapViewport} focus={query} selectedWildfire={fireFocus} features={featureData} route={routeData} terrain={terrain} light={theme === 'light'}
          wildfires={wildfires} imagery={imagery.layer} day={imagery.day} opacity={opacity}
          onFailure={() => { setGlobe(false); setGlobeFailed(true); setWildfires([]); setFireFocus(null); }}
          onPick={pick} onInspect={inspect} onMove={setMapViewport} /> : <Map query={query} items={visibleItems} intelligenceItems={visibleIntelligence} visible selected={selected} onSelect={inspect} onPick={pick}/>}<div className="map-caption">{query ? <div><strong>{query.latitude.toFixed(4)}, {query.longitude.toFixed(4)}</strong><span>{query.radiusKm} km radius, past {query.days} days</span></div> : <div><strong>{t("Select a point to begin")}</strong><span>{t("Choose a point on the map or search for a town.")}</span></div>}</div></div>
      <aside id="location-inspector" className={`context-inspector ${sheetOpen?'sheet-expanded':'sheet-collapsed'}`} aria-label={t("Location inspection")}><button className="sheet-handle" aria-expanded={sheetOpen} aria-controls="location-inspector-content" onClick={()=>setSheetOpen(!sheetOpen)}>{t(sheetOpen?'Collapse evidence panel':'Expand evidence panel')}</button><div id="location-inspector-content" className="inspector-content">
        <div className="inspector-heading"><h2>{t("Location evidence")}</h2><button ref={collapseInspector} className="icon-button" aria-label={t("Hide evidence panel")} title={t("Hide evidence panel")} aria-controls="location-inspector" aria-expanded={true} onClick={() => toggleDesktopInspector(false)}><Icon name="close" size={17}/></button></div>
        <div className="inspector-tabs" role="tablist" aria-label={t("Location panels")}>{[['context','Context'],['evidence','Selection'],['alerts','Alerts'],['weather','Weather']].map(([id,label]) => <button key={id} id={`panel-tab-${id}`} role="tab" aria-selected={tab === id} aria-controls={`panel-${id}`} tabIndex={tab === id ? 0 : -1} onKeyDown={e=>{if(['ArrowLeft','ArrowRight','Home','End'].includes(e.key)){e.preventDefault();const ids=['context','evidence','alerts','weather'];const index=ids.indexOf(tab);const next=e.key==='Home'?0:e.key==='End'?3:(index+(e.key==='ArrowRight'?1:3))%4;setTab(ids[next]);document.getElementById(`panel-tab-${ids[next]}`)?.focus();}}} onClick={() => setTab(id)}>{t(label)}</button>)}</div>
        <div className="inspector-body"><div id="panel-context" role="tabpanel" aria-labelledby="panel-tab-context" hidden={tab !== 'context'}><RiskSummary risk={risk} hazards={hazards} hasQuery={!!query} onRetry={retryRisk}/></div>
          <div id="panel-evidence" role="tabpanel" aria-labelledby="panel-tab-evidence" hidden={tab !== 'evidence'}>{selectedIntelligence?<IntelligenceDetails key={selectedIntelligence.event.id+selectedIntelligence.event.updatedAt} item={selectedIntelligence}/>:event ? <section className="selected-evidence"><span className="tag">{informationLabel(event.event.informationType)}</span><h2>{event.event.title}</h2><p>{event.event.source === 'FIRMS' ? 'Thermal detection' : displayLabel(event.event.hazardType)} · {event.event.source}</p><dl className="inspection-data">{event.event.hazardType === 'EARTHQUAKE' && <div><dt>Magnitude</dt><dd>{event.event.measurements.magnitude ?? 'Not reported'}</dd></div>}<div><dt>Distance</dt><dd>{event.distanceKm.toFixed(1)} km</dd></div><div><dt>Coordinates</dt><dd>{event.event.latitude.toFixed(4)}, {event.event.longitude.toFixed(4)}</dd></div><div><dt>Provider severity</dt><dd>{reportedLabel(event.event.severity) ?? 'Not specified by source'}</dd></div><div><dt>Source confidence</dt><dd>{reportedLabel(event.event.confidence) ?? 'Not specified by source'}</dd></div><div><dt>Event time</dt><dd>{formatTimestamp(event.event.startedAt)}</dd></div><div><dt>Source update</dt><dd>{event.event.sourceUpdatedAt ? formatTimestamp(event.event.sourceUpdatedAt) : 'Not supplied'}</dd></div><div><dt>Retrieved</dt><dd>{formatTimestamp(event.event.retrievedAt ?? hazards.data!.fetchedAt)}</dd></div></dl><a className="text-link" href={safeSourceUrl(event.event.sourceUrl)} target="_blank" rel="noreferrer">Original source <Icon name="external" size={14}/></a><p className="scope-note">A reported point is not an affected area. Source severity is not local travel risk.</p></section> : <div className="inspector-empty"><h2>{t("No report selected")}</h2><p>{t("Select a marker or an evidence item to inspect its source, measurements and timestamps.")}</p></div>}</div>
          <div id="panel-alerts" role="tabpanel" aria-labelledby="panel-tab-alerts" hidden={tab !== 'alerts'}><div className="selected-evidence"><h2>{t("Weather alerts and event records")}</h2><p>NWS covers the United States and served territories. NASA EONET locations are approximate. Where source coverage is unavailable, reports may be missing.</p>{intelligence.loading&&<p role="status">{t("Retrieving source alerts…")}</p>}{intelligence.error&&<p role="alert">{intelligence.error}</p>}{intelligence.data?.sources.map(source=><details key={source.source} open><summary>{source.source}: {coverageLabel(source.coverageStatus)}</summary>{source.limitations.map(note=><p key={note}>{providerNote(note)}</p>)}</details>)}<a className="text-link" href="#intelligence-evidence">View reports for this area</a><p><Link href="/insights">Browse the source timeline</Link></p></div></div>
          <div id="panel-weather" role="tabpanel" aria-labelledby="panel-tab-weather" hidden={tab !== 'weather'}><WeatherPanel weather={weather} hasQuery={!!query} onRetry={() => query && load(query)}/></div></div>
        </div>
      </aside>
    </section>
    {globe && supplement.items.length > 0 && (!supplement.historical || historical) && <section className="feature-card">
      <h2>{historical ? 'Archive records on the globe' : 'Recent source records on the globe'}</h2>
      <ul>{supplement.items.filter(item => featureData.points.features.some(feature => feature.properties?.id === `INTELLIGENCE:${item.event.source}:${item.event.id}`)
        || featureData.geometry.features.some(feature => feature.properties?.id === `INTELLIGENCE:${item.event.source}:${item.event.id}`)).map(item => {
        const id = `INTELLIGENCE:${item.event.source}:${item.event.id}`;
        return <li key={id}><button onClick={() => inspect(id)}>{item.event.title}</button> · {item.event.source}</li>;
      })}</ul>
    </section>}
    <section id="intelligence-evidence">{intelligence.loading&&<p role="status">{t("Retrieving source alerts…")}</p>}{intelligence.error&&<p className="error" role="alert">Source alerts unavailable. {intelligence.error}</p>}{intelligence.data&&<IntelligenceList data={intelligence.data} onSelect={inspect} selected={selected}/>}</section>
    <DisasterList hazards={hazards} hasQuery={!!query} selected={selected} onSelect={inspect} onRetry={() => query && load(query)}/>
  </main>;
}
