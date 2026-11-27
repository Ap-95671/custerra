'use client';

import dynamic from 'next/dynamic';
import { useMemo, useState, type FormEvent } from 'react';
import { z } from 'zod';
import { floodMethod, floodModel, loadTerrain, locateCell, summarizeScenario, terrainBounds, type SamplePoint, type Terrain } from '../../lib/research/floodScenario';
import TerrainCredits from '../map/TerrainCredits';
const Picker = dynamic(() => import('../map/CoordinatePicker'), { ssr: false });
const ResultMap = dynamic(() => import('./ScenarioMap'), { ssr: false });
const storageKey = 'custerra.flood-lab.v1';
const settingsSchema = z.object({
  latitude: z.number().min(-85).max(85), longitude: z.number().min(-180).max(180),
  first: z.number().positive().max(30), second: z.number().positive().max(30),
  variation: z.number().min(0).max(10), inventory: z.string().max(16_000),
});
type Settings = z.infer<typeof settingsSchema>;
type Result = { settings: Settings; terrain: Terrain; scenarios: [ReturnType<typeof summarizeScenario>, ReturnType<typeof summarizeScenario>] };

function pointsFrom(text: string): SamplePoint[] {
  if (!text.trim()) return [];
  const rows = text.trim().split(/\r?\n/);
  if (rows.length > 100) throw new Error('Supply at most 100 inventory points.');
  return rows.map((row, index) => {
    const parts = row.split(',').map(part => part.trim());
    if (parts.length !== 3 || !parts.every(Boolean) || parts[0].length > 80) {
      throw new Error(`Use name, latitude, longitude on inventory line ${index + 1}.`);
    }
    const point = { label: parts[0], latitude: Number(parts[1]), longitude: Number(parts[2]) };
    locateCell(point.latitude,point.longitude,12);
    return point;
  });
}

function download(result: Result) {
  const serial = {
    model: floodModel, methodReference: floodMethod, classification: 'hypothetical terrain screening',
    settings: result.settings, tile: {
      ...result.terrain, elevations: Array.from(result.terrain.elevations, value => Number.isFinite(value) ? value : null),
    },
    bounds: terrainBounds(result.terrain),
    scenarios: result.scenarios.map(({ predicted, ...data }) => ({ ...data, cells: predicted.cells, touchesEdge: predicted.touchesEdge,
      touchesMissing: predicted.touchesMissing, rowMajorMask: Array.from(predicted.mask), coordinateOrder: 'columns west to east, rows north to south' })),
  };
  const target = URL.createObjectURL(new Blob([JSON.stringify(serial)], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = target;
  link.download = 'custerra-hypothetical-flood-scenario.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(target), 10_000);
}

function Laboratory() {
  const [revision, setRevision] = useState(0);
  const [settings, setSettings] = useState<Settings>();
  const [latitude, setLatitude] = useState('');
  const [longitude, setLongitude] = useState('');
  const [result, setResult] = useState<Result>();
  const [variant, setVariant] = useState<0 | 1>(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const point = latitude === '' || longitude === '' ? null : { latitude: Number(latitude), longitude: Number(longitude) };
  const seed = useMemo<[number,number]>(() => [result?.settings.latitude ?? 0,result?.settings.longitude ?? 0], [result]);
  const scenario = result?.scenarios[variant];

  function values(form: HTMLFormElement) {
    const data = new FormData(form);
    return settingsSchema.parse({
      latitude: Number(latitude), longitude: Number(longitude), first: Number(data.get('first')),
      second: Number(data.get('second')), variation: Number(data.get('variation')), inventory: data.get('inventory'),
    });
  }

  async function run(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true); setError(''); setMessage('');
    try {
      const config = values(event.currentTarget);
      const points = pointsFrom(config.inventory);
      const cell = locateCell(config.latitude,config.longitude,12);
      const terrain = result?.terrain.x === cell.x && result?.terrain.y === cell.y ? result.terrain
        : await loadTerrain(cell,12,AbortSignal.timeout(12_000));
      setResult({ settings: config, terrain, scenarios: [
        summarizeScenario(terrain,cell,config.first,config.variation,points),
        summarizeScenario(terrain,cell,config.second,config.variation,points),
      ] });
      setVariant(0);
    } catch (failure) {
      setError(failure instanceof Error && failure.name === 'Error' ? failure.message : 'Check the inputs and elevation coverage, then try again.');
      setResult(undefined);
    } finally {
      setBusy(false);
    }
  }

  function save(button: HTMLButtonElement) {
    const form = button.form;
    if (!form?.reportValidity()) return;
    try {
      const next = values(form);
      pointsFrom(next.inventory);
      localStorage.setItem(storageKey,JSON.stringify(next));
      setError('');
      setMessage('Scenario inputs saved to this browser.');
    } catch { setError('Check your inputs and browser storage before saving.'); }
  }

  function restore() {
    try {
      const stored = localStorage.getItem(storageKey);
      if (!stored) { setMessage('No saved scenario is available in this browser.'); return; }
      const next = settingsSchema.parse(JSON.parse(stored));
      setSettings(next);
      setLatitude(String(next.latitude));
      setLongitude(String(next.longitude));
      setRevision(previous => previous + 1);
      setError('');
      setMessage('Saved inputs loaded.');
    } catch { setError('The saved scenario could not be loaded.'); }
  }

  return <>
    <p>This educational model maps cells connected to a starting point below a specified water level. Use results to compare assumptions. Follow official forecasts and warnings for emergency decisions.</p>
    <section className="feature-card">
      <h2>Connected flood inundation scenario</h2>
      <Picker point={point} onPick={next => { if (!busy) { setLatitude(String(next.latitude)); setLongitude(String(next.longitude)); } }} />
      <form key={revision} onSubmit={run}><fieldset disabled={busy}>
        <div className="field-pair">
          <label>Starting latitude<input required value={latitude} type="number" min={-85} max={85} step="any" onChange={event => setLatitude(event.target.value)} /></label>
          <label>Starting longitude<input required value={longitude} type="number" min={-180} max={180} step="any" onChange={event => setLongitude(event.target.value)} /></label>
        </div>
        <div className="field-pair">
          <label>Scenario A rise above starting terrain (m)<input name="first" required type="number" step="0.1" min="0.1" max={30} defaultValue={settings?.first ?? 2} /></label>
          <label>Scenario B rise above starting terrain (m)<input name="second" required type="number" step="0.1" min="0.1" max={30} defaultValue={settings?.second ?? 4} /></label>
        </div>
        <label>Water-level sensitivity (±m)<input name="variation" required type="number" step="0.1" min={0} max={10} defaultValue={settings?.variation ?? 0.5} /></label>
        <label>Optional exposure inventory (name, latitude, longitude per line)<textarea name="inventory" maxLength={16_000} rows={3} defaultValue={settings?.inventory} /></label>
        <div className="feature-actions"><button className="primary">Run both scenarios</button>
          <button type="button" onClick={event => save(event.currentTarget)}>Save inputs in this browser</button>
          <button type="button" onClick={restore}>Load saved inputs</button>
        </div>
      </fieldset></form>
      {busy && <p role="status">Loading elevation and calculating connected cells…</p>}
      {error && <p role="alert" className="error">{error}</p>}
      {message && <p role="status">{message}</p>}
    </section>
    {result && scenario && <section className="feature-card">
      <h2>Scenario comparison</h2>
      <p>Changes to the form apply when you run both scenarios again.</p>
      <div className="feature-actions">
        <button aria-pressed={variant === 0} onClick={() => setVariant(0)}>Show scenario A</button>
        <button aria-pressed={variant === 1} onClick={() => setVariant(1)}>Show scenario B</button>
        <button onClick={() => download(result)}>Download inputs and results</button>
      </div>
      <ResultMap terrain={result.terrain} mask={scenario.predicted.mask} seed={seed} />
      <dl className="inspection-data">{result.scenarios.map((value, index) => <div key={index}>
        <dt>Scenario {index === 0 ? 'A' : 'B'} · {value.riseM} m rise</dt>
        <dd>{value.areaKm2.toFixed(3)} km² within the tile. Sensitivity range {value.lowerKm2.toFixed(3)}–{value.upperKm2.toFixed(3)} km².</dd>
      </div>)}</dl>
      <p>Starting terrain elevation {scenario.seedElevation.toFixed(2)} m. Modeled water plane {scenario.waterLevelM.toFixed(2)} m.</p>
      {scenario.predicted.touchesEdge && <p>The modeled cells reach the edge of the elevation tile. Area beyond the tile is unassessed.</p>}
      {scenario.predicted.touchesMissing && <p>Missing elevation data interrupt some connections.</p>}
      {scenario.overlaps.length > 0 && <><h3>Overlap with supplied inventory points</h3><ul>{scenario.overlaps.map((point, index) => <li key={index}>{point.label} · {point.available ? point.overlaps ? 'Inside modeled cells' : 'Outside modeled cells' : 'Elevation unavailable'}</li>)}</ul></>}
      {scenario.pointsOutsideTile > 0 && <p>{scenario.pointsOutsideTile} inventory points fall outside the tile.</p>}
      <p><a href={result.terrain.url}>Elevation tile</a></p>
    </section>}
    <section className="feature-card"><h2>Method and limitations</h2>
      <p>The method uses shared cell edges on a single zoom-12 elevation tile. A fixed water plane ignores flow velocity, rainfall duration, channel capacity, and drainage or levee behavior. Sensitivity describes the specified change in the water plane and carries no statistical confidence level.</p>
      <p><a href={floodMethod}>USGS planar inundation method and assumptions</a></p>
      <TerrainCredits />
    </section>
  </>;
}

export default function FloodLab() {
  return <main className="feature-page simulation-workspace"><div className="page-heading"><h1>Disaster simulation laboratory</h1></div><Laboratory /></main>;
}
