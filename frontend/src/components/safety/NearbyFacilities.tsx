'use client';

import { useEffect, useRef, useState } from 'react';
import { z } from 'zod';
import { formatTimestamp } from '../../lib/utils/dateUtils';

const categories = {
  HOSPITAL: 'Hospitals and medical centers',
  POLICE: 'Police stations',
  FIRE: 'Fire and EMS stations',
  SHELTER: 'Disaster shelters listed as open',
} as const;
type Category = keyof typeof categories;
const directorySchema = z.object({
  status: z.enum(['AVAILABLE', 'BUSY', 'UNAVAILABLE']),
  category: z.enum(['HOSPITAL', 'POLICE', 'FIRE', 'SHELTER']),
  radiusKm: z.number().positive(),
  source: z.string(),
  sourceUrl: z.url({ protocol: /^https$/, hostname: /^(?:carto\.nationalmap\.gov|gis\.fema\.gov)$/ }),
  retrievedAt: z.iso.datetime({ offset: true }).nullable(),
  incomplete: z.boolean(),
  facilities: z.array(z.object({
    id: z.number().int().positive(),
    name: z.string(),
    address: z.string(),
    distanceKm: z.number().nonnegative(),
    sourceDate: z.iso.datetime({ offset: true }).nullable(),
  })).max(15),
});
type Directory = z.infer<typeof directorySchema>;
const base = (process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:8080').replace(/\/$/, '');
const shelterFreshnessMs = 120_000;

export default function NearbyFacilities({ position }: { position: Pick<GeolocationCoordinates, 'latitude' | 'longitude'> | null }) {
  const [category, setCategory] = useState<Category>('HOSPITAL');
  const [directory, setDirectory] = useState<Directory | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [now, setNow] = useState(0);
  const pending = useRef<AbortController | null>(null);

  useEffect(() => () => pending.current?.abort(), []);
  useEffect(() => {
    if (directory?.category !== 'SHELTER' || !directory.retrievedAt) return;
    const tick = () => setNow(Date.now());
    const timer = setInterval(tick, 1000);
    window.addEventListener('focus', tick);
    return () => { clearInterval(timer); window.removeEventListener('focus', tick); };
  }, [directory]);

  async function search() {
    if (!position || pending.current) return;
    const request = new AbortController();
    pending.current = request;
    setDirectory(null);
    setBusy(true);
    setMessage('');
    const parameters = new URLSearchParams({
      category,
      latitudeCell: String(Math.round(position.latitude * 10)),
      longitudeCell: String(Math.round(position.longitude * 10)),
    });
    try {
      const response = await fetch(base + '/api/v1/intelligence/emergency/facilities?' + parameters, {
        cache: 'no-store', credentials: 'omit', headers: { Accept: 'application/json' },
        signal: AbortSignal.any([request.signal, AbortSignal.timeout(11000)]),
      });
      if (!response.ok) throw new Error('Directory request failed');
      const result = directorySchema.parse(await response.json());
      if (result.category !== category) throw new Error('Unexpected directory category');
      if (request.signal.aborted) return;
      setDirectory(result);
      setNow(Date.now());
    } catch {
      if (!request.signal.aborted) setMessage('The facility directory is unavailable. Check with your local authorities.');
    } finally {
      pending.current = null;
      if (!request.signal.aborted) setBusy(false);
    }
  }

  const shelter = directory?.category === 'SHELTER';
  const age = directory?.retrievedAt ? now - Date.parse(directory.retrievedAt) : Infinity;
  const stale = shelter && directory.status === 'AVAILABLE' && (age < -30000 || age > shelterFreshnessMs);
  const showResults = directory?.status === 'AVAILABLE' && !stale;

  return <section className="feature-card" aria-labelledby="emergency-facilities">
    <h2 id="emergency-facilities">Nearby facilities in the United States</h2>
    <p>Show your location above first. Searching sends a rounded location to Custerra and the directory provider. Distances are straight-line estimates from that search area.</p>
    <form onSubmit={event => { event.preventDefault(); void search(); }}>
      <div className="emergency-actions emergency-facility-search">
        <label>Facility type
          <select value={category} disabled={busy} onChange={event => {
            setCategory(event.target.value as Category); setDirectory(null); setMessage('');
          }}>
            {Object.entries(categories).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <button type="submit" disabled={!position || busy}>Search nearby facilities</button>
      </div>
    </form>
    {busy && <p role="status">Looking up nearby facilities…</p>}
    {message && <p role="status">{message}</p>}
    {directory && <p className="timestamp"><a href={directory.sourceUrl}>{directory.source}</a>
      {directory.retrievedAt && <> · Source checked <time dateTime={directory.retrievedAt}>{formatTimestamp(directory.retrievedAt)}</time></>}
    </p>}
    {directory?.status === 'BUSY' && <p role="status">The facility lookup is busy. Try again shortly or check with your local authorities.</p>}
    {directory?.status === 'UNAVAILABLE' && <p role="status">The facility directory is unavailable. Check with your local authorities.</p>}
    {stale && <p role="status">The shelter results are out of date. Search again or confirm availability with local authorities.</p>}
    {showResults && <>
      {directory.facilities.length > 0 && <p>{shelter ? 'FEMA listed these shelters as open when checked. Confirm capacity and access with local authorities before travelling.'
        : 'These are mapped facilities. Opening hours, emergency departments and ability to accept visitors are unconfirmed.'}</p>}
      {directory.incomplete && <p>Additional listings may be available from the source.</p>}
      {directory.facilities.length === 0 ? <p role="status">No listings were returned within {directory.radiusKm} km of the search area. Contact the responsible agency for local options.</p> :
        <ul className="emergency-facilities">
          {directory.facilities.map(facility => <li key={facility.id}>
            <strong>{facility.name}</strong> · {facility.distanceKm.toFixed(1)} km
            {facility.address && <div>{facility.address}</div>}
            {facility.sourceDate && <small>{shelter ? 'Opening reported' : 'Record loaded by USGS'} <time dateTime={facility.sourceDate}>
              {new Date(facility.sourceDate).toLocaleDateString(undefined, { dateStyle: 'medium', timeZone: 'UTC' })}
            </time></small>}
          </li>)}
        </ul>}
    </>}
  </section>;
}
