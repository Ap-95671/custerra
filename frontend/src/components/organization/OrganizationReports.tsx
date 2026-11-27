'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { z } from 'zod';
import { privateJson } from '../../lib/api/privateApi';
import { useLocale } from '../../lib/i18n/locale';
import { safeSourceUrl } from '../../types/hazard';

const entry = z.object({ id: z.string().uuid(), status: z.string(), trigger: z.string(),
  receivedAt: z.string(), finishedAt: z.string().nullable() });
const overviewSchema = z.object({
  schedule: z.object({ cadenceHours: z.number(), nextRunAt: z.string().nullable(), hazardTypes: z.array(z.string()) }),
  reports: z.array(entry),
});
const reportSchema = z.object({
  version: z.number(), id: z.string().uuid(), assessedAt: z.string(), hazardTypes: z.array(z.string()),
  sources: z.array(z.object({ source: z.string(), coverage: z.string(), retrievedAt: z.string().nullable(), limitations: z.array(z.string()) })),
  assets: z.array(z.object({ assetId: z.string().uuid(), name: z.string(), radiusKm: z.number(), coverage: z.string(), matchedRecords: z.number(),
    examples: z.array(z.object({ title: z.string(), source: z.string(), sourceUrl: z.string().nullable(), hazard: z.string(),
      evidenceType: z.string(), state: z.string(), updatedAt: z.string().nullable() })),
  })),
});
const hazards = {
  EARTHQUAKE: 'Earthquake', FLOOD: 'Flood', LANDSLIDE: 'Landslide', WILDFIRE: 'Wildfire', TSUNAMI: 'Tsunami',
  CYCLONE: 'Cyclone', HURRICANE: 'Hurricane', TYPHOON: 'Typhoon', TORNADO: 'Tornado',
  VOLCANIC_ERUPTION: 'Volcanic eruption', SEVERE_WEATHER: 'Severe weather',
};
const states: Record<string, string> = { QUEUED: 'Queued', RUNNING: 'Assessing', READY: 'Ready', FAILED: 'Assessment failed' };

export function OrganizationReports({ tenant }: { tenant: string }) {
  const { dateTime, t } = useLocale();
  const [opened, setOpened] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [overview, setOverview] = useState<z.infer<typeof overviewSchema>>();
  const [report, setReport] = useState<z.infer<typeof reportSchema>>();
  const base = `organizations/${tenant}/asset-reports`;
  const refresh = useCallback(async () => setOverview(await privateJson(base, overviewSchema)), [base]);
  const pending = overview?.reports.some(item => item.status === 'QUEUED' || item.status === 'RUNNING') ?? false;

  useEffect(() => {
    if (!opened || !pending) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) void refresh().catch(() => setError('Could not refresh report status.'));
    }, 3500);
    return () => window.clearInterval(timer);
  }, [opened, pending, refresh]);

  async function perform(action: () => Promise<unknown>) {
    setBusy(true);
    setError('');
    try { await action(); }
    catch (failure) { setError(failure instanceof Error ? failure.message : 'Request failed.'); }
    finally { setBusy(false); }
  }

  function configure(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    void perform(async () => {
      await privateJson(`${base}/schedule`, z.null(), 'PUT', {
        cadenceHours: Number(form.get('cadence')), hazardTypes: form.getAll('hazard'),
      });
      await refresh();
    });
  }

  function exportReport(data: z.infer<typeof reportSchema>) {
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `custerra-asset-report-${data.id}.json`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
  }

  return <details className="feature-card" onToggle={event => {
    setOpened(event.currentTarget.open);
    if (event.currentTarget.open) void perform(refresh);
    else setReport(undefined);
  }}>
    <summary>{t('Scheduled asset reports')}</summary>
    <p>{t('Reports summarize matching source records for registered assets and show gaps in source coverage.')}</p>
    {error && <p role="alert" className="error">{t(error)}</p>}
    <div className="feature-actions">
      <button disabled={busy} onClick={() => void perform(refresh)}>{t('Refresh reports')}</button>
      <button disabled={busy || pending} onClick={() => void perform(async () => {
        await privateJson(base, z.object({ id: z.string().uuid() }), 'POST');
        await refresh();
      })}>{t('Generate asset report')}</button>
    </div>
    {overview && <>
      <form onSubmit={configure} key={`${overview.schedule.cadenceHours}:${overview.schedule.hazardTypes.join(',')}`}>
        <fieldset disabled={busy}><legend>{t('Report schedule and hazards')}</legend>
          <label>{t('Frequency')}<select name="cadence" defaultValue={overview.schedule.cadenceHours}>
            <option value="0">{t('On demand only')}</option><option value="6">{t('Every 6 hours')}</option>
            <option value="12">{t('Every 12 hours')}</option><option value="24">{t('Every day')}</option>
          </select></label>
          <p>{t('Leave all hazard boxes clear to include every hazard in the source feeds.')}</p>
          <div className="feature-actions">{Object.entries(hazards).map(([key, label]) =>
            <label key={key}><input type="checkbox" name="hazard" value={key} defaultChecked={overview.schedule.hazardTypes.includes(key)} />{t(label)}</label>
          )}</div>
          <button>{t('Save report settings')}</button>
        </fieldset>
      </form>
      {overview.schedule.nextRunAt && <p>{t('Next scheduled run')} · {dateTime(overview.schedule.nextRunAt)}</p>}
      {!overview.reports.length && <p>{t('No asset reports have been requested.')}</p>}
      {!!overview.reports.length && <ul>{overview.reports.map(item => <li key={item.id}>
        <p>{dateTime(item.receivedAt)} · {t(item.trigger === 'SCHEDULED' ? 'Scheduled' : 'On demand')} · {t(states[item.status] ?? item.status)}</p>
        {item.status === 'READY' && <button disabled={busy} onClick={() => void perform(async () =>
          setReport(await privateJson(`${base}/${item.id}`, reportSchema))
        )}>{t('Open asset report')}</button>}
      </li>)}</ul>}
    </>}
    {report && <section>
      <h3>{t('Asset assessment')} · {dateTime(report.assessedAt)}</h3>
      <div className="feature-actions">
        <button onClick={() => exportReport(report)}>{t('Download asset report JSON')}</button>
        <button onClick={() => setReport(undefined)}>{t('Close asset report')}</button>
      </div>
      <h4>{t('Source coverage')}</h4>
      <ul>{report.sources.map(source => <li key={source.source}>{source.source} · {source.coverage} · {source.retrievedAt && dateTime(source.retrievedAt)}
        {!!source.limitations.length && <p>{source.limitations.join(' ')}</p>}
      </li>)}</ul>
      {!report.assets.length && <p>{t('No assets are registered.')}</p>}
      {!!report.assets.length && <ul>{report.assets.map(asset => <li key={asset.assetId}><strong>{asset.name}</strong> · {asset.coverage} · {t('Matching records')} {asset.matchedRecords}
        {!!asset.examples.length && <ul>{asset.examples.map((item, index) => {
          const url = safeSourceUrl(item.sourceUrl ?? '');
          return <li key={index}>{url ? <a href={url} rel="noopener noreferrer" target="_blank">{item.title}</a> : item.title}
            {' · '}{item.source} · {item.evidenceType} · {item.state}</li>;
        })}</ul>}
      </li>)}</ul>}
    </section>}
  </details>;
}
