"use client";
import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { SessionGate } from '../auth/SessionProvider';
import { api } from '../../lib/api/journeyApi';
import { historyListSchema, historySchema, type History } from '../../types/history';
import { formatTimestamp } from '../../lib/utils/dateUtils';
import type { z } from 'zod';
import HistoricalResult from './HistoricalResult';

function HistoryWorkspace() {
  const [data, setData] = useState<History | null>(null);
  const [error, setError] = useState(''); const [busy, setBusy] = useState(false); const [id, setId] = useState('');
  const [saved, setSaved] = useState<z.infer<typeof historyListSchema> | null>(null);
  const [savedPage, setSavedPage] = useState(0);
  const [listing, setListing] = useState(false);
  const [listError, setListError] = useState('');
  async function run(action: () => Promise<History>) {
    setBusy(true); setError(''); setData(null);
    try { const result = await action(); setData(result); setId(result.id); }
    catch (e) { setError(e instanceof Error ? e.message : 'Request failed.'); }
    finally { setBusy(false); }
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); const f = new FormData(e.currentTarget);
    const body = { latitude: Number(f.get('latitude')), longitude: Number(f.get('longitude')), radiusKm: Number(f.get('radius')), minMagnitude: Number(f.get('magnitude')), from: `${f.get('from')}T00:00:00Z`, to: `${f.get('to')}T00:00:00Z` };
    void run(() => api('history/earthquakes', historySchema, 'POST', body));
  }
  async function list(page: number) {
    setListing(true);
    setListError('');
    try {
      const result = await api('history/earthquakes?page=' + page, historyListSchema);
      setSaved(result);
      setSavedPage(page);
    } catch (failure) { setListError(failure instanceof Error ? failure.message : 'Saved history is unavailable.'); }
    finally { setListing(false); }
  }
  return <><p>Search the USGS earthquake catalog by date, distance and magnitude. Results are saved to your account. Observed frequency does not predict future earthquakes.</p>
    <form className="feature-card" onSubmit={submit}><fieldset disabled={busy}><legend>Historical query</legend><div className="feature-fields">
      <label>Latitude<input name="latitude" type="number" step="any" min="-90" max="90" required/></label><label>Longitude<input name="longitude" type="number" step="any" min="-180" max="180" required/></label>
      <label>Radius (km)<input name="radius" type="number" min="1" max="1000" defaultValue="100" required/></label><label>Minimum magnitude<input name="magnitude" type="number" min="0" max="10" step="0.1" defaultValue="4" required/></label>
      <label>From · UTC, inclusive<input name="from" type="date" min="1900-01-01" required/></label><label>To · UTC, exclusive<input name="to" type="date" min="1900-01-02" required/></label>
    </div><p>Use a past window of 1–3,660 days. At most 2,000 events are retained; incomplete results withhold frequency.</p><button type="submit">Retrieve & save history</button></fieldset></form>
    <section className="feature-card" aria-labelledby="saved-history">
      <h2 id="saved-history">Saved earthquake history</h2>
      <button type="button" disabled={listing} onClick={() => void list(0)}>{saved ? 'Refresh saved history' : 'Browse saved history'}</button>
      {listing && <p role="status">Loading saved history…</p>}
      {listError && <p role="alert">{listError}</p>}
      {saved && (saved.snapshots.length === 0 ? <p>No saved snapshots on this page.</p> : <ul>
        {saved.snapshots.map(snapshot => <li key={snapshot.id}>
          <button type="button" disabled={busy} onClick={() => void run(() => api(`history/earthquakes/${snapshot.id}`, historySchema))}>
            {snapshot.truncated ? 'At least ' : ''}{snapshot.eventCount} {snapshot.eventCount === 1 ? 'observation' : 'observations'} · saved {formatTimestamp(snapshot.fetchedAt)}
          </button>
          <p className="timestamp">{snapshot.query.from.slice(0, 10)} to {snapshot.query.to.slice(0, 10)} · {snapshot.query.latitude.toFixed(2)}, {snapshot.query.longitude.toFixed(2)} · {snapshot.query.radiusKm} km</p>
        </li>)}
      </ul>)}
      {saved && (savedPage > 0 || saved.hasNext) && <div className="feature-actions">
        <button type="button" disabled={listing || savedPage === 0} onClick={() => void list(savedPage - 1)}>Previous snapshots</button>
        <button type="button" disabled={listing || !saved.hasNext} onClick={() => void list(savedPage + 1)}>More snapshots</button>
      </div>}
      <details><summary>Open a snapshot by ID</summary>
        <form onSubmit={e => { e.preventDefault(); if (/^[0-9a-f-]{36}$/i.test(id)) void run(() => api(`history/earthquakes/${id}`, historySchema)); else setError('Enter a valid snapshot ID.'); }}><label>Saved snapshot ID<input required value={id} onChange={e => setId(e.target.value)}/></label><button disabled={busy}>Load snapshot</button></form>
      </details>
    </section>
    {busy && <p role="status">Retrieving historical evidence…</p>}{error && <p role="alert">{error}</p>}
    {data && <HistoricalResult key={data.id} data={data}/> }
  </>;
}
export default function HistoryExplorer() { return <div className="app-shell"><main className="feature-page"><div className="page-heading"><h1>Earthquake history</h1><Link href="/history/events">Browse disaster history</Link></div><SessionGate><HistoryWorkspace/></SessionGate></main></div>; }
