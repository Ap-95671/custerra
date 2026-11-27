'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { querySchema } from '../../types/hazard';
import { routeInputSchema } from '../../types/journey';

const operations = {
  nearby: { path: '/api/v1/b2b/hazards/nearby', label: 'Nearby earthquake observations' },
  location: { path: '/api/v1/b2b/risk/location', label: 'Location activity assessment' },
  route: { path: '/api/v1/b2b/risk/route', label: 'Route proximity assessment' },
};
type Operation = keyof typeof operations;

const routeExample = JSON.stringify({
  points: [{ latitude: 37.77, longitude: -122.42 }, { latitude: 37.87, longitude: -122.27 }],
  corridorKm: 25, days: 7, minMagnitude: 4,
}, null, 2);

async function preview(response: Response) {
  if (!response.body) return 'The API returned an empty response.';
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let bytes = 0;
  let content = '';
  try {
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;
      bytes += chunk.value.length;
      if (bytes > 200_000) { await reader.cancel(); return 'The response exceeds the 200 KB preview limit.'; }
      content += decoder.decode(chunk.value, { stream: true });
    }
    try { return JSON.stringify(JSON.parse(content + decoder.decode()), null, 2); }
    catch { return 'The API returned a non-JSON response.'; }
  } finally { reader.releaseLock(); }
}

export default function ApiExplorer() {
  const [operation, setOperation] = useState<Operation>('nearby');
  const [result, setResult] = useState<{ status: number; content: string } | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const active = useRef<AbortController | null>(null);

  useEffect(() => () => active.current?.abort(), []);

  async function run(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    const keyInput = form.elements.namedItem('key');
    let key = String(fields.get('key') ?? '').trim();
    if (keyInput instanceof HTMLInputElement) keyInput.value = '';
    setResult(null);
    setError('');
    if (!key) { setError('Enter an API key with the selected operation scope.'); return; }

    const isRoute = operation === 'route';
    let url = operations[operation].path;
    let body: string | undefined;
    try {
      if (isRoute) {
        body = JSON.stringify(routeInputSchema.parse(JSON.parse(String(fields.get('request')))));
      } else {
        const names = ['latitude', 'longitude', 'radiusKm', 'days'] as const;
        if (names.some(name => !String(fields.get(name) ?? '').trim())) throw new Error('Missing query field');
        const query = querySchema.parse(Object.fromEntries(names.map(name => [name, Number(fields.get(name))])));
        url += '?' + new URLSearchParams(Object.entries(query).map(([name, value]) => [name, String(value)]));
      }
    } catch {
      setError(isRoute ? 'Provide a valid route request with two to twenty points and supported limits.' : 'Check the coordinates, radius and days.');
      return;
    }

    const controller = new AbortController();
    active.current?.abort();
    active.current = controller;
    setBusy(true);
    try {
      const headers = new Headers({ Authorization: 'Bearer ' + key, Accept: 'application/json' });
      key = '';
      if (isRoute) headers.set('Content-Type', 'application/json');
      const response = await fetch(url, { method: isRoute ? 'POST' : 'GET', body, headers, cache: 'no-store',
        credentials: 'omit', redirect: 'error', signal: AbortSignal.any([controller.signal, AbortSignal.timeout(25000)]) });
      const content = await preview(response);
      if (!controller.signal.aborted) setResult({ status: response.status, content });
    } catch {
      if (!controller.signal.aborted) setError('The API could not be reached. Check the same-origin API configuration and try again.');
    } finally {
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  return <section className="feature-card">
    <h2>API explorer</h2>
    <details>
      <summary>Send a scoped test request</summary>
      <p>Requests use your installation’s API and count toward the key’s quota. The key input clears on submission.</p>
      <form onSubmit={run}><fieldset disabled={busy}>
        <div className="feature-fields">
          <label>API operation<select value={operation} onChange={event => { setOperation(event.target.value as Operation); setResult(null); setError(''); }}>
            {Object.entries(operations).map(([code, entry]) => <option value={code} key={code}>{entry.label}</option>)}
          </select></label>
          <label>API key for this request<input name="key" type="password" autoComplete="off" spellCheck={false} required maxLength={200}/></label>
        </div>
        {operation === 'route' ? <label>Route JSON<textarea name="request" rows={10} maxLength={8000} required defaultValue={routeExample}/></label>
          : <div className="feature-fields">
            <label>API latitude<input name="latitude" type="number" min="-90" max="90" step="any" required/></label>
            <label>API longitude<input name="longitude" type="number" min="-180" max="180" step="any" required/></label>
            <label>API radius (km)<input name="radiusKm" type="number" min="1" max="1000" step="any" defaultValue="100" required/></label>
            <label>API lookback (days)<input name="days" type="number" min="1" max="30" defaultValue="7" required/></label>
          </div>}
        <button className="primary" type="submit">Send API request</button>
      </fieldset></form>
      {busy && <p role="status">Waiting for the API response…</p>}
      {error && <p role="alert">{error}</p>}
      {result && <section aria-label="API response"><h3>HTTP {result.status}</h3><pre className="api-response-preview">{result.content}</pre></section>}
    </details>
  </section>;
}
