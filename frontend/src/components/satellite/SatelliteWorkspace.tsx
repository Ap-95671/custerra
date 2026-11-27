'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { archiveStart, baseProducts, isoDay, overlayProducts, type Imagery, type ImageryOverlay, type ImagerySelection, type Product } from '../../lib/maps/gibs';
import { api } from '../../lib/api/journeyApi';
import { formatTimestamp } from '../../lib/utils/dateUtils';
import { wildfireCoverageMessage, wildfireMapSchema, wildfireSource, type WildfireMapReport } from '../../types/wildfire';
import WildfireCoverageDetails from '../map/WildfireCoverageDetails';
import styles from './satellite.module.css';

const SatelliteMap = dynamic(() => import('./SatelliteMap'), {
  ssr: false,
  loading: () => <div className={styles.pending} role="status">Loading satellite map…</div>,
});
const noWildfires: WildfireMapReport['items'] = [];

function DateInput({ label, name, initial, today }: { label: string; name: string; initial: string; today: string }) {
  return <label>{label} (UTC)
    <input type="date" name={name} min={archiveStart} max={today} required defaultValue={initial} />
  </label>;
}

export default function SatelliteWorkspace({ initial, latitude, longitude, zoom, today, polar, invalidLinkedDates }: {
  initial: ImagerySelection;
  latitude: number;
  longitude: number;
  zoom: number;
  today: string;
  polar: boolean;
  invalidLinkedDates: boolean;
}) {
  const [selection, setSelection] = useState(initial);
  const [split, setSplit] = useState(50);
  const [overlayOpacity, setOverlayOpacity] = useState(75);
  const [error, setError] = useState(invalidLinkedDates ? 'The linked dates are outside the archive or out of order. Choose new dates to compare.' : '');
  const [perimeters, setPerimeters] = useState<WildfireMapReport | null>(null);
  const [checkingPerimeters, setCheckingPerimeters] = useState(false);
  const [perimetersFailed, setPerimetersFailed] = useState(false);
  const fireRequest = useRef<AbortController | null>(null);
  useEffect(() => () => fireRequest.current?.abort(), []);
  const imagery: Product = baseProducts[selection.imagery];
  const overlay: Product | undefined = selection.overlay ? overlayProducts[selection.overlay] : undefined;

  async function loadPerimeters() {
    const request = new AbortController();
    fireRequest.current = request;
    setCheckingPerimeters(true);
    setPerimetersFailed(false);
    setPerimeters(null);
    try {
      const report = await api('intelligence/wildfire-perimeters', wildfireMapSchema, 'GET', undefined, request.signal);
      if (!request.signal.aborted) setPerimeters(report);
    } catch {
      if (!request.signal.aborted) setPerimetersFailed(true);
    } finally {
      if (!request.signal.aborted) setCheckingPerimeters(false);
    }
  }

  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const before = String(fields.get('before') ?? '');
    const after = String(fields.get('after') ?? '');
    const imagery = String(fields.get('imagery') ?? '');
    const overlay = String(fields.get('overlay') ?? '');
    if (!isoDay(before) || !isoDay(after) || before < archiveStart || after > today || before >= after) {
      setError('Choose an earlier before date and a later after date within the archive.');
      return;
    }
    if (!Object.hasOwn(baseProducts, imagery) || (overlay && !Object.hasOwn(overlayProducts, overlay))) return;
    setError('');
    setSelection({ before, after, imagery: imagery as Imagery, overlay: overlay as ImageryOverlay });
  }

  return <main className="feature-page">
    <div className="page-heading">
      <h1>Satellite imagery</h1>
      <Link className="button" href="/insights">Hazard insights</Link>
    </div>
    <p>Compare NASA satellite imagery from two dates. Pan or zoom to explore the same place on both sides.</p>
    {polar && <p>The map stops near 85° north and south. The linked location is outside this imagery view.</p>}

    <form className={styles.filters} onSubmit={apply}>
      <DateInput label="Before" name="before" initial={initial.before} today={today} />
      <DateInput label="After" name="after" initial={initial.after} today={today} />
      <div>
        <label htmlFor="satellite-imagery">Terra MODIS imagery</label>
        <select id="satellite-imagery" name="imagery" defaultValue={initial.imagery}>
          {Object.entries(baseProducts).map(([key, product]) => <option key={key} value={key}>{product.title}</option>)}
        </select>
      </div>
      <div>
        <label htmlFor="satellite-overlay">Overlay</label>
        <select id="satellite-overlay" name="overlay" defaultValue={initial.overlay}>
          <option value="">None</option>
          {Object.entries(overlayProducts).map(([key, product]) => <option key={key} value={key}>{product.title}</option>)}
        </select>
      </div>
      <button type="submit" className="primary">Apply imagery</button>
      {error && <p role="alert" className={styles.error}>{error}</p>}
    </form>

    <SatelliteMap selection={selection} latitude={latitude} longitude={longitude} zoom={zoom} split={split}
      overlayOpacity={overlayOpacity} wildfires={perimeters?.items ?? noWildfires} />

    <div className={styles.controls}>
      <label>Comparison slider
        <input type="range" min={0} max={100} value={split} aria-valuetext={`${split}% before, ${100 - split}% after`}
          onChange={event => setSplit(Number(event.target.value))} />
      </label>
      {overlay && <label>Overlay opacity
        <input type="range" min={0} max={100} value={overlayOpacity} aria-valuetext={`${overlayOpacity}%`}
          onChange={event => setOverlayOpacity(Number(event.target.value))} />
      </label>}
    </div>

    <section className={styles.notes} aria-label="Wildfire perimeter reference">
      <div className="feature-actions">
        <button type="button" disabled={checkingPerimeters} onClick={() => void loadPerimeters()}>Load wildfire perimeter reference</button>
        {perimeters && <button type="button" onClick={() => setPerimeters(null)}>Hide wildfire perimeter reference</button>}
      </div>
      <p>The NIFC snapshot appears in orange across both dates. Each incident has its own mapping date.</p>
      {checkingPerimeters && <p role="status">Checking wildfire perimeters…</p>}
      {perimetersFailed && <p role="alert">The wildfire perimeter feed could not be checked.</p>}
      {perimeters && <p role="status">{wildfireCoverageMessage[perimeters.coverage]} {perimeters.items.length} mapped perimeters in the snapshot.
        {perimeters.retrievedAt && ` Retrieved ${formatTimestamp(perimeters.retrievedAt)}.`}
        {(perimeters.rejected > 0 || perimeters.truncated) && ' Some source geometries were excluded.'}</p>}
      {perimeters && <WildfireCoverageDetails report={perimeters} />}
      {perimeters && perimeters.items.length > 0 && <details><summary>View incident mapping dates</summary>
        <ul>{perimeters.items.map(({ incident }) => <li key={incident.id}>{incident.name} · {incident.mappedAt
          ? `Mapped ${formatTimestamp(incident.mappedAt)}` : 'Mapping date unavailable'}
          {incident.sourceUpdatedAt && ` · source updated ${formatTimestamp(incident.sourceUpdatedAt)}`}</li>)}</ul>
      </details>}
      <p><a href={wildfireSource}>NIFC perimeter source</a></p>
    </section>

    <section className={styles.notes} aria-label="Imagery sources and coverage">
      <p>NASA GIBS dates identify daily mosaics. Acquisition times vary by location. Cloud cover, missing swaths and processing delays can leave gaps. The underlying map remains visible where tiles are unavailable.</p>
      {imagery.note && <p>{imagery.note}</p>}
      {overlay && <p>{overlay.note}</p>}
      <div className={styles.sources}>
        <a href="https://nasa-gibs.github.io/gibs-api-docs/">NASA GIBS · Earth Science Data and Information System</a>
        <a href={imagery.source}>Imagery documentation</a>
        {overlay && <a href={overlay.source}>Overlay documentation</a>}
        {overlay?.legend && <a href={overlay.legend}>NASA color legend</a>}
      </div>
    </section>
  </main>;
}
