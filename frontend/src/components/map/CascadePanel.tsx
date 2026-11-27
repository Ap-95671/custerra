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
      if (!controller.signal.aborted) setResult(data);
    } catch {
      if (!controller.signal.aborted) setError('The source report or cascade context could not be retrieved.');
    } finally {
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  return <details>
    <summary>Secondary hazard context</summary>
    <p>Review related physical mechanisms and overlapping reports. Use official notices for warnings.</p>
    <button type="button" disabled={busy} onClick={inspect}>{result ? 'Refresh context' : 'Check secondary hazards'}</button>
    {busy && <p role="status">Checking source evidence…</p>}
    {error && <p role="alert">{error}</p>}
    {result && <>
      <p className="timestamp">Checked {formatTimestamp(result.assessedAt)}</p>
      {result.mechanisms.length === 0 && <p>No mechanism matched the available source evidence.</p>}
      {result.mechanisms.map(rule => <section key={rule.title}>
        <h3>{rule.title}</h3>
        <p>{rule.mechanism} <a href={safeSourceUrl(rule.reference)}>Scientific source</a></p>
        <p>{rule.assessment === 'OVERLAPPING_REPORTS' ? 'Reports overlap in source geometry and time. Causation is unverified.' : 'Physical mechanism only. Local occurrence is unverified.'}</p>
        {rule.related.length > 0 && <ul>{rule.related.map(report => <li key={report.url + report.issuedAt}>
          <a href={safeSourceUrl(report.url)}>{report.title}</a> · {report.source} · {formatTimestamp(report.issuedAt)}
        </li>)}</ul>}
      </section>)}
    </>}
  </details>;
}
