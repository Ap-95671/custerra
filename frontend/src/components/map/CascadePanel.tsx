'use client';

import { useEffect, useRef, useState } from 'react';
import { z } from 'zod';
import { api } from '../../lib/api/journeyApi';
import { formatTimestamp } from '../../lib/utils/dateUtils';
import { safeSourceUrl } from '../../types/hazard';
import type { IntelligenceItem } from '../../types/intelligence';

const timing = z.iso.datetime({ offset: true });
const resultSchema = z.object({
  assessedAt: timing,
  mechanisms: z.array(z.object({
    title: z.string(), mechanism: z.string(), reference: z.string(), assessment: z.enum(['MECHANISM_ONLY', 'OVERLAPPING_REPORTS']),
    related: z.array(z.object({ title: z.string(), source: z.string(), issuedAt: timing, url: z.string() })).max(5),
  })).max(30),
});

export default function CascadePanel({ item }: { item: IntelligenceItem }) {
  const [result, setResult] = useState<z.infer<typeof resultSchema> | null>(null);
  const [selected, setSelected] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => active.current?.abort(), []);

  async function inspect() {
    const controller = new AbortController();
    active.current?.abort();
    active.current = controller;
    setBusy(true); setError('');
    try {
      const data = await api('intelligence/cascades', resultSchema, 'POST', { source: item.event.source, id: item.event.id }, controller.signal);
      if (!controller.signal.aborted) { setResult(data); setSelected(0); }
    } catch {
      if (!controller.signal.aborted) setError('The source report or cascade context could not be retrieved.');
    } finally {
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  const mechanism = result?.mechanisms[selected];
  return <details>
    <summary>Secondary hazard context</summary>
    <p>Review related physical mechanisms and overlapping reports. Use official notices for warnings.</p>
    <button type="button" disabled={busy} onClick={inspect}>{result ? 'Refresh context' : 'Check secondary hazards'}</button>
    {busy && <p role="status">Checking source evidence…</p>}
    {error && <p role="alert">{error}</p>}
    {result && <>
      <p className="timestamp">Checked {formatTimestamp(result.assessedAt)}</p>
      {result.mechanisms.length === 0 && <p>No mechanism matched the available source evidence.</p>}
      {mechanism && <div className="cascade-graph" aria-label="Source report and related hazard mechanisms">
        <p className="cascade-origin"><strong>{item.event.title}</strong><br /><small>{item.event.source} · {formatTimestamp(item.event.issuedAt)}</small></p>
        <ul className="cascade-branches">{result.mechanisms.map((rule,index) => <li key={rule.title}>
          <button type="button" aria-pressed={selected === index} onClick={() => setSelected(index)}>
            {rule.title}<small>{rule.assessment === 'OVERLAPPING_REPORTS' ? `${rule.related.length} overlapping source reports` : 'Documented mechanism'}</small>
          </button>
        </li>)}</ul>
        <section aria-live="polite">
          <h3>{mechanism.title}</h3>
          <p>{mechanism.mechanism} <a href={safeSourceUrl(mechanism.reference)}>Scientific source</a></p>
          <p>{mechanism.assessment === 'OVERLAPPING_REPORTS' ? 'Reports overlap in source geometry and time. Causation is unverified.' : 'Physical mechanism only. Local occurrence is unverified.'}</p>
          {mechanism.related.length > 0 && <ul>{mechanism.related.map(report => <li key={report.url + report.issuedAt}>
            <a href={safeSourceUrl(report.url)}>{report.title}</a> · {report.source} · {formatTimestamp(report.issuedAt)}
          </li>)}</ul>}
        </section>
      </div>}
    </>}
  </details>;
}
