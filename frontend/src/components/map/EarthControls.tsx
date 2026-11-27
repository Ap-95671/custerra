'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { z } from 'zod';
import { useSession } from '../auth/SessionProvider';
import { api } from '../../lib/api/journeyApi';
import { archiveSchema } from '../../types/history';
import { intelligenceSchema, type IntelligenceItem } from '../../types/intelligence';
import { journeySchema, type Journey } from '../../types/journey';
import { archiveStart, baseProducts, dateIsPublished, overlayProducts } from '../../lib/maps/gibs';
import { globeFamilies, type GlobeFamily } from '../../lib/maps/globe';
import TerrainCredits from './TerrainCredits';
import WildfireCoverageDetails from './WildfireCoverageDetails';
import type { GlobeImagery } from './EarthRenderer';
import { safeSourceUrl } from '../../types/hazard';
import { formatTimestamp } from '../../lib/utils/dateUtils';
import { wildfireCoverageMessage, wildfireMapSchema, wildfireSource, type WildfireMapReport, type WildfirePerimeter } from '../../types/wildfire';

export default function EarthControls({
  families, setFamilies, terrain, setTerrain, areas, setAreas, setImagery, setOpacity, onRecords, onRoute, onWildfires, onFireFocus,
}: {
  families: ReadonlySet<GlobeFamily>; setFamilies: (families: Set<GlobeFamily>) => void;
  terrain: boolean; setTerrain: (enabled: boolean) => void; areas: boolean; setAreas: (enabled: boolean) => void;
  setImagery: (imagery: { layer: GlobeImagery; day: string }) => void; setOpacity: (value: number) => void;
  onRecords: (items: IntelligenceItem[], historical: boolean) => void; onRoute: (journey: Journey | null) => void;
  onWildfires: (items: WildfirePerimeter[]) => void; onFireFocus: (item: WildfirePerimeter | null) => void;
}) {
  const { user } = useSession();
  const [now] = useState(() => new Date().toISOString().slice(0,10));
  const [day, setDay] = useState(() => new Date(Date.now() - 86_400_000).toISOString().slice(0,10));
  const [layer, setLayer] = useState<GlobeImagery>('');
  const [journeys, setJourneys] = useState<Journey[]>([]);
  const [fireReport, setFireReport] = useState<WildfireMapReport | null>(null);
  const [fireSelection, setFireSelection] = useState('');
  const [status, setStatus] = useState('');
  const [job, setJob] = useState('');
  const controller = useRef<AbortController>(null);
  useEffect(() => () => controller.current?.abort(), []);

  async function load(name: string, work: (signal: AbortSignal) => Promise<void>) {
    controller.current?.abort();
    const current = new AbortController();
    controller.current = current;
    setJob(name);
    setStatus('');
    try { await work(current.signal); }
    catch (failure) {
      if (!current.signal.aborted) setStatus(failure instanceof Error ? failure.message : 'Source unavailable.');
    } finally { if (!current.signal.aborted) setJob(''); }
  }

  function imagery(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!layer) { setImagery({ layer: '', day: '' }); return; }
    void load('imagery', async signal => {
      const product = layer === 'natural' || layer === 'infrared' ? baseProducts[layer] : overlayProducts[layer];
      setImagery({ layer: '', day: '' });
      if (!await dateIsPublished(product, day, signal)) {
        setStatus('NASA did not publish this product for the selected date.');
        return;
      }
      if (signal.aborted) return;
      setImagery({ layer, day });
      setStatus(`${product.title} · product date ${day} UTC.`);
    });
  }

  function updateWildfires(report: WildfireMapReport | null) {
    setFireReport(report);
    setFireSelection('');
    onFireFocus(null);
    onWildfires(report?.items ?? []);
  }

  const selectedFire = fireReport?.items.find(item => String(item.incident.id) === fireSelection)?.incident;

  return <details className="layer-card" open>
    <summary>Globe layers and dates</summary>
    <fieldset><legend>Hazard types</legend>{globeFamilies.map(family => <label className="layer-toggle" key={family}>
      <input type="checkbox" checked={families.has(family)} onChange={event => {
        const next = new Set(families);
        if (event.target.checked) next.add(family); else next.delete(family);
        setFamilies(next);
      }} />{family}
    </label>)}</fieldset>
    <label className="layer-toggle"><input type="checkbox" checked={areas} onChange={event => setAreas(event.target.checked)} />Source boundaries and tracks</label>
    <label className="layer-toggle"><input type="checkbox" checked={terrain} onChange={event => setTerrain(event.target.checked)} />Terrain elevation</label>
    <button disabled={Boolean(job)} onClick={() => void load('current', async signal => {
      const snapshot = await api('intelligence/timeline', intelligenceSchema, 'GET', undefined,signal);
      if (signal.aborted) return;
      onRecords(snapshot.items,false);
      setStatus(snapshot.sources.map(source => `${source.source} · ${source.coverageStatus.toLowerCase()}`).join(' · ') || 'Source coverage is unavailable.');
    })}>Load recent global reports</button>
    <fieldset><legend>U.S. wildfire perimeters</legend>
      <button disabled={Boolean(job)} onClick={() => void load('fires', async signal => {
        updateWildfires(null);
        const report = await api('intelligence/wildfire-perimeters', wildfireMapSchema, 'GET', undefined, signal);
        if (!signal.aborted) updateWildfires(report);
      })}>Load wildfire perimeters</button>
      {fireReport && <>
        <p role="status">{wildfireCoverageMessage[fireReport.coverage]} {fireReport.items.length} mapped perimeters.</p>
        {fireReport.retrievedAt && <p>Retrieved {formatTimestamp(fireReport.retrievedAt)}.</p>}
        {(fireReport.rejected > 0 || fireReport.truncated) && <p>Some source geometries were excluded.</p>}
        <WildfireCoverageDetails report={fireReport} />
        {fireReport.items.length > 0 && <><label>Focus a wildfire<select value={fireSelection} onChange={event => {
          setFireSelection(event.target.value);
          onFireFocus(fireReport.items.find(item => String(item.incident.id) === event.target.value) ?? null);
        }}><option value="">Choose an incident</option>{fireReport.items.map(({ incident }) =>
          <option key={incident.id} value={incident.id}>{incident.name}</option>)}</select></label>
          {selectedFire && <p>{selectedFire.mappedAt ? `Mapped ${formatTimestamp(selectedFire.mappedAt)}` : 'Mapping date unavailable'}
            {selectedFire.sourceUpdatedAt && ` · source updated ${formatTimestamp(selectedFire.sourceUpdatedAt)}`}
            {selectedFire.sourceAcres !== null && ` · ${selectedFire.sourceAcres.toLocaleString()} acres reported`}.</p>}
          <button type="button" onClick={() => updateWildfires(null)}>Hide wildfire perimeters</button></>}
      </>}
      <p><a href={safeSourceUrl(fireReport?.sourceUrl ?? wildfireSource)}>NIFC perimeter source</a></p>
    </fieldset>
    <fieldset><legend>Archive and satellite date</legend>
      <label>UTC date<input type="date" value={day} min={archiveStart} max={now} onChange={event => setDay(event.target.value)} /></label>
      {user ? <button disabled={Boolean(job) || !day} onClick={() => void load('archive', async signal => {
        const archive = await api(`history/events?from=${day}&through=${day}`, archiveSchema, 'GET', undefined, signal);
        if (signal.aborted) return;
        onRecords(archive.records.map(event => ({ event, state: 'HISTORICAL', spatial: null })),true);
        setStatus(`${archive.records.length} records for ${day} UTC. ${archive.sources.map(source => source.detail).join(' ')}`);
      })}>Load archive on globe</button> : <p><Link href="/login">Sign in to browse the archive</Link></p>}
      <button disabled={Boolean(job)} onClick={() => onRecords([],false)}>Return to current area</button>
    </fieldset>
    <form onSubmit={imagery}><fieldset disabled={Boolean(job)}>
      <label>Satellite imagery<select value={layer} onChange={event => setLayer(event.target.value as GlobeImagery)}>
        <option value="">Off</option><option value="natural">MODIS natural color</option><option value="infrared">MODIS false color</option>
        <option value="flood">MODIS flood detection, 3-day product</option><option value="radar">OPERA Sentinel-1 surface water</option>
        <option value="optical">OPERA Landsat and Sentinel-2 surface water</option>
      </select></label>
      <label>Imagery opacity<input type="range" min="0" max="1" step="0.05" defaultValue="0.85" onChange={event => setOpacity(Number(event.target.value))} /></label>
      <button disabled={Boolean(layer) && !day}>Apply imagery</button>
      <p>Satellite dates refer to published browse products. Coverage can vary by tile.</p>
    </fieldset></form>
    {user && <fieldset><legend>Saved journey</legend>
      <button disabled={Boolean(job)} onClick={() => void load('journeys', async signal => {
        const rows = await api('journeys', z.array(journeySchema), 'GET', undefined, signal);
        if (signal.aborted) return;
        setJourneys(rows);
        setStatus(rows.length ? 'Choose a journey to display.' : 'No saved journeys.');
      })}>Load my journeys</button>
      {journeys.length > 0 && <label>Journey to display<select defaultValue="" onChange={event => onRoute(journeys.find(journey => journey.id === event.target.value) ?? null)}>
        <option value="">Hide journey</option>{journeys.map(journey => <option value={journey.id} key={journey.id}>{journey.name}</option>)}
      </select></label>}
    </fieldset>}
    <TerrainCredits />
    {job && <p role="status">Checking source coverage…</p>}
    {status && <p role="status">{status}</p>}
  </details>;
}
