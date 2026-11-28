'use client';

import { useLocale } from '../../lib/i18n/locale';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { SessionGate } from '../auth/SessionProvider';
import { api } from '../../lib/api/journeyApi';
import { safeSourceUrl } from '../../types/hazard';
import { archiveSchema, type ArchivedReports as Window } from '../../types/history';
import { displayLabel, reportedLabel } from '../../lib/utils/displayLabels';
import { formatTimestamp } from '../../lib/utils/dateUtils';

const Map = dynamic(() => import('../intelligence/IntelligenceMap'), { ssr: false });
type Record = Window['records'][number];
const identity = (record: Record) => record.source + ':' + record.id;
const sourceLabel = (source: string) => source === 'NWS' ? 'National Weather Service' : 'NASA EONET';

function imageryLink(record: Record) {
  const position = record.track.at(-1);
  const day = record.updatedAt.slice(0, 10);
  const next = new Date(day + 'T00:00:00Z');
  next.setUTCDate(next.getUTCDate() - 7);
  const query = new URLSearchParams({ before: next.toISOString().slice(0, 10), after: day });
  if (position) {
    query.set('latitude', String(position.latitude));
    query.set('longitude', String(position.longitude));
  }
  return '/satellite?' + query;
}

function Reports() {
  const [data, setData] = useState<Window | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [hazard, setHazard] = useState('all');
  const [source, setSource] = useState('all');
  const [severity, setSeverity] = useState('all');
  const [region, setRegion] = useState('');
  const [selected, setSelected] = useState<string | null>(null);
  const [comparison, setComparison] = useState<string[]>([]);
  const [shown, setShown] = useState(20);
  const current = useRef<AbortController | null>(null);
  useEffect(() => () => current.current?.abort(), []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const from = String(form.get('from')), through = String(form.get('through'));
    if (from > through || Date.parse(through) - Date.parse(from) >= 90 * 86400000) {
      setError('Choose an inclusive window of up to 90 UTC days.');
      return;
    }
    const controller = new AbortController();
    current.current?.abort();
    current.current = controller;
    setBusy(true); setError(''); setData(null); setSelected(null); setComparison([]); setShown(20);
    try {
      const result = await api('history/events?' + new URLSearchParams({ from, through }), archiveSchema, 'GET', undefined, controller.signal);
      if (!controller.signal.aborted) setData(result);
    } catch (failure) {
      if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : 'Unable to retrieve historical reports.');
    } finally { if (!controller.signal.aborted) setBusy(false); }
  }

  const records = useMemo(() => data?.records.filter(record => (hazard === 'all' || record.hazardType === hazard)
    && (source === 'all' || record.source === source)
    && (severity === 'all' || (reportedLabel(record.severity) ?? 'Unknown') === severity)
    && (record.areaDescription + ' ' + record.title).toLowerCase().includes(region.trim().toLowerCase())) ?? [],
  [data, hazard, source, severity, region]);
  const mapItems = useMemo(() => records.map(event => ({ event, state: 'ARCHIVED', spatial: null })), [records]);
  const inspected = records.find(record => identity(record) === selected);
  const pinned = data?.records.filter(record => comparison.includes(identity(record))) ?? [];
  return <>
    <p>Browse recorded NASA EONET events and recent U.S. weather notices. Use earthquake history for USGS catalog counts.</p>
    <form className="feature-card" onSubmit={submit}>
      <div className="feature-fields">
        <label>From (UTC)<input type="date" name="from" min="2000-01-01" required/></label>
        <label>Through (UTC)<input type="date" name="through" min="2000-01-01" required/></label>
      </div>
      <p>Both dates are included, up to 90 days. Source and date coverage vary.</p>
      <button className="primary" disabled={busy}>Retrieve historical reports</button>
    </form>
    {busy && <p role="status">Retrieving source archives…</p>}
    {error && <p role="alert">{error}</p>}
    {data && <>
      <section className="feature-card" aria-label="Historical report filters">
        <div className="feature-fields">
          <label>Source<select value={source} onChange={event => { setSource(event.target.value); setShown(20); }}>
            <option value="all">All sources</option><option value="EONET">NASA EONET</option><option value="NWS">National Weather Service</option>
          </select></label>
          <label>Hazard family<select value={hazard} onChange={event => { setHazard(event.target.value); setShown(20); }}>
            <option value="all">All hazards</option>{[...new Set(data.records.map(record => record.hazardType))].sort().map(type => <option value={type} key={type}>{displayLabel(type)}</option>)}
          </select></label>
          <label>Reported severity<select value={severity} onChange={event => { setSeverity(event.target.value); setShown(20); }}>
            <option value="all">All severities</option>{['Minor', 'Moderate', 'Severe', 'Extreme', 'Unknown'].map(level => <option key={level}>{level}</option>)}
          </select></label>
          <label>Area or place name<input value={region} onChange={event => { setRegion(event.target.value); setShown(20); }}/></label>
        </div>
        {data.sources.map(item => <p className="timestamp" key={item.name}><strong>{sourceLabel(item.name)}</strong> · {item.detail}{item.retrievedAt && ' Retrieved ' + formatTimestamp(item.retrievedAt)}</p>)}
      </section>
      <div className="split-intelligence">
        <section className="feature-card" aria-label="Historical source records">
          <h2>{records.length} matching source records</h2>
          {records.length > 0 && <Map items={mapItems} selected={selected} onSelect={setSelected}/>}
          {records.length === 0 && <p>These filters returned no records from the available sources.</p>}
          <ol>{records.slice(0, shown).map(record => <li key={identity(record)}>
            <button type="button" aria-pressed={selected === identity(record)} onClick={() => setSelected(identity(record))}>{record.title}</button>
            <p className="timestamp">{sourceLabel(record.source)} · {formatTimestamp(record.updatedAt)}</p>
          </li>)}</ol>
          {shown < records.length && <button type="button" onClick={() => setShown(shown + 20)}>Show more reports</button>}
        </section>
        {inspected && <section className="feature-card" aria-label="Selected historical report">
          <h2>{inspected.title}</h2>
          <p>{sourceLabel(inspected.source)} · {displayLabel(inspected.hazardType)}</p>
          <p>Source time {formatTimestamp(inspected.updatedAt)} · Severity {reportedLabel(inspected.severity) ?? 'unavailable'}</p>
          {inspected.description && <p lang={inspected.language || undefined}>{inspected.description}</p>}
          <p><a href={safeSourceUrl(inspected.sourceUrl)}>Original source record</a></p>
          <p><Link href={imageryLink(inspected)}>Compare satellite dates</Link></p>
          <button type="button" disabled={comparison.length === 2 && !comparison.includes(identity(inspected))}
            onClick={() => setComparison(comparison.includes(identity(inspected)) ? comparison.filter(id => id !== identity(inspected)) : [...comparison, identity(inspected)])}>
            {comparison.includes(identity(inspected)) ? 'Remove from comparison' : 'Add to comparison'}
          </button>
        </section>}
      </div>
      {pinned.length > 0 && <section className="feature-card" aria-label="Historical report comparison">
        <h2>Compare reports</h2>
        <div className="feature-fields">{pinned.map(record => <div key={identity(record)}>
          <h3>{record.title}</h3>
          <p>{sourceLabel(record.source)} · {formatTimestamp(record.updatedAt)}</p>
          <p>Source severity {reportedLabel(record.severity) ?? 'unavailable'}</p>
          <button type="button" onClick={() => setComparison(comparison.filter(id => id !== identity(record)))}>Remove {record.title}</button>
        </div>)}</div>
      </section>}
    </>}
  </>;
}

export default function HistoricalEvents() {
  const { t } = useLocale();
  return <main className="feature-page">
    <div className="page-heading"><h1>Disaster history</h1><div className="feature-actions"><Link href="/history">Earthquake history</Link><Link href="/history/floods">{t('Historical flood footprints')}</Link><Link href="/insights/cyclones">{t('Cyclone advisories')}</Link></div></div>
    <SessionGate><Reports/></SessionGate>
  </main>;
}
