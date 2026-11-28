'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { z } from 'zod';
import { privateJson, privateRequest } from '../../lib/api/privateApi';
import { useLocale } from '../../lib/i18n/locale';
import { watchHazards } from '../../types/intelligence';
import { displayLabel } from '../../lib/utils/displayLabels';

const portfolioSchema = z.object({
  id: z.uuid(), name: z.string(), cadenceHours: z.number(), hazardTypes: z.array(z.string()),
  notifyInWorkspace: z.boolean(), nextRunAt: z.string().nullable(), needsReview: z.boolean(), lastError: z.string().nullable(),
  assessment: z.object({
    assessedAt: z.string(), registeredJourneys: z.number(), intersectingJourneys: z.number(),
    incompleteJourneys: z.number(), sourceCoverage: z.array(z.string()), hazardTypes: z.array(z.string()),
  }).nullable(),
});
const sharesSchema = z.array(z.object({ journeyId: z.uuid(), expiresAt: z.string() }));
const journeysSchema = z.array(z.object({ id: z.uuid(), name: z.string(), status: z.string() }));
const entitlementSchema = z.object({
  plan: z.object({ name: z.string(), dailyLimit: z.number(), minuteLimit: z.number(), features: z.array(z.string()) }),
  subscriptionStatus: z.enum(['ACTIVE', 'SUSPENDED', 'ENDED']),
  closedUsage: z.array(z.object({ day: z.string(), admittedRequests: z.number().int() })),
});

export function OrganizationTravel({ tenant, canManage }: { tenant: string; canManage: boolean }) {
  const { t, dateTime } = useLocale();
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState('');
  const [portfolios, setPortfolios] = useState<z.infer<typeof portfolioSchema>[]>([]);
  const [shares, setShares] = useState<z.infer<typeof sharesSchema>>([]);
  const [journeys, setJourneys] = useState<z.infer<typeof journeysSchema>>([]);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const base = `organizations/${tenant}/travel`;
  const portfolio = portfolios.find(row => row.id === selected);
  const route = `${base}/${selected}`;

  async function load() {
    setPortfolios(await privateJson(base, z.array(portfolioSchema)));
  }

  useEffect(() => {
    if (!open) return;
    let ignore = false;
    void Promise.all([privateJson(base, z.array(portfolioSchema)), privateJson('journeys', journeysSchema)])
      .then(([rows, mine]) => { if (!ignore) { setPortfolios(rows); setJourneys(mine); } })
      .catch(() => { if (!ignore) setFailed(true); });
    return () => { ignore = true; };
  }, [base, open]);

  useEffect(() => {
    if (!selected || !open) return;
    let ignore = false;
    void privateJson(`${route}/shares`, sharesSchema).then(rows => { if (!ignore) setShares(rows); })
      .catch(() => { if (!ignore) setFailed(true); });
    return () => { ignore = true; };
  }, [selected, route, open]);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setFailed(false);
    try { await action(); }
    catch { setFailed(true); }
    finally { setBusy(false); }
  }

  function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const name = new FormData(form).get('name');
    void run(async () => {
      const row = await privateJson(base, portfolioSchema, 'POST', { name });
      await load();
      setShares([]);
      setSelected(row.id);
      form.reset();
    });
  }

  function configure(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    void run(async () => {
      await privateJson(`${route}/policy`, z.null(), 'PUT', {
        cadenceHours: Number(fields.get('cadence')), hazardTypes: fields.getAll('hazards'),
        notifyInWorkspace: fields.has('notify'),
      });
      await load();
    });
  }

  function share(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const path = `${route}/shares/${encodeURIComponent(String(fields.get('journey')))}`;
    void run(async () => {
      await privateJson(path, z.null(), 'PUT', { expiresAt: new Date(String(fields.get('expires'))).toISOString() });
      setShares(await privateJson(`${route}/shares`, sharesSchema));
      await load();
    });
  }

  async function download() {
    const data = await privateJson(`${route}/export`, z.object({
      version: z.number(), exportedAt: z.string(), portfolio: portfolioSchema,
    }));
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'custerra-travel-portfolio.json';
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return <section className="feature-card">
    <h2>{t('Travel portfolios')}</h2>
    <p>{t('Portfolio reports show aggregate route evidence. Members choose whether to contribute their own saved journeys.')}</p>
    <button aria-expanded={open} aria-controls="travel-workspace" onClick={() => setOpen(value => !value)}>{open ? t('Close travel workspace') : t('Open travel workspace')}</button>
    <div id="travel-workspace" hidden={!open}>
      {open && <>
        <div className="feature-fields">
          <label>{t('Travel portfolio')}<select value={selected} disabled={busy} onChange={event => {
            setShares([]); setSelected(event.target.value);
          }}>
            <option value="">{t('Choose a travel portfolio')}</option>
            {portfolios.map(row => <option key={row.id} value={row.id}>{row.name}</option>)}
          </select></label>
          {canManage && <form onSubmit={create}><fieldset disabled={busy}>
            <label>{t('New portfolio name')}<input name="name" required minLength={3} maxLength={100} /></label>
            <button>{t('Create portfolio')}</button>
          </fieldset></form>}
        </div>
        {portfolio && <div key={portfolio.id}>
          <h3>{portfolio.name}</h3>
          {portfolio.needsReview && <p role="status">{t('An assessment found source evidence intersecting registered routes.')}</p>}
          {portfolio.lastError && <p role="status">{t('The most recent travel assessment was unavailable.')}</p>}
          {portfolio.assessment ? <dl>
            <div><dt>{t('Assessed')}</dt><dd>{dateTime(portfolio.assessment.assessedAt)}</dd></div>
            <div><dt>{t('Registered journeys')}</dt><dd>{portfolio.assessment.registeredJourneys}</dd></div>
            <div><dt>{t('Journeys with source intersections')}</dt><dd>{portfolio.assessment.intersectingJourneys}</dd></div>
            <div><dt>{t('Journeys with incomplete coverage')}</dt><dd>{portfolio.assessment.incompleteJourneys}</dd></div>
          </dl> : <p>{t('No current portfolio assessment.')}</p>}
          {portfolio.nextRunAt && <p>{t('Assessment scheduled from')} {dateTime(portfolio.nextRunAt)}</p>}
          <form onSubmit={share}><fieldset disabled={busy}>
            <label>{t('Your saved journey')}<select name="journey" required defaultValue="">
              <option value="">{t('Choose one of your journeys')}</option>
              {journeys.filter(row => ['ACTIVE', 'PAUSED', 'PLANNED'].includes(row.status)).map(row => <option key={row.id} value={row.id}>{row.name}</option>)}
            </select></label>
            <label>{t('Sharing expiry')}<input name="expires" type="datetime-local" required /></label>
            <button>{t('Allow aggregate assessment')}</button>
          </fieldset></form>
          {shares.map(row => <p key={row.journeyId}>{journeys.find(item => item.id === row.journeyId)?.name ?? t('Saved journey')} · {dateTime(row.expiresAt)}
            {' '}<button disabled={busy} onClick={() => void run(async () => {
              await privateJson(`${route}/shares/${row.journeyId}`, z.null(), 'DELETE');
              setShares(await privateJson(`${route}/shares`, sharesSchema));
              await load();
            })}>{t('Revoke portfolio sharing')}</button>
          </p>)}
          {canManage && <>
            <form onSubmit={configure} key={JSON.stringify([portfolio.cadenceHours, portfolio.hazardTypes, portfolio.notifyInWorkspace])}>
              <fieldset disabled={busy}><legend>{t('Assessment policy')}</legend>
                <label>{t('Schedule')}<select name="cadence" defaultValue={portfolio.cadenceHours}>
                  <option value="0">{t('On demand')}</option>
                  {[6, 12, 24].map(value => <option key={value} value={value}>{value} {t('hours')}</option>)}
                </select></label>
                <label>{t('Hazard filter')}<select name="hazards" multiple defaultValue={portfolio.hazardTypes}>
                  {watchHazards.map(hazard => <option value={hazard} key={hazard}>{displayLabel(hazard)}</option>)}
                </select></label>
                <label><input type="checkbox" name="notify" defaultChecked={portfolio.notifyInWorkspace} /> {t('Show portfolio notices in this workspace')}</label>
                <button>{t('Save assessment policy')}</button>
              </fieldset>
            </form>
            <div className="feature-actions">
              <button disabled={busy} onClick={() => void run(async () => {
                const response = await privateRequest(`${route}/assess`, 'POST');
                if (!response.ok) throw new Error('Travel assessment request rejected');
                await load();
              })}>{t('Queue assessment')}</button>
              <button disabled={busy} onClick={() => void run(download)}>{t('Export portfolio report')}</button>
            </div>
          </>}
        </div>}
        <button disabled={busy} onClick={() => void run(load)}>{t('Refresh portfolios')}</button>
        {failed && <p role="alert">{t('The travel workspace request could not be completed.')}</p>}
      </>}
    </div>
  </section>;
}

export function OrganizationEntitlements({ tenant }: { tenant: string }) {
  const { t } = useLocale();
  const [environment, setEnvironment] = useState<'LIVE' | 'SANDBOX'>('LIVE');
  const [loaded, setLoaded] = useState<{ environment: typeof environment; data: z.infer<typeof entitlementSchema> }>();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const data = loaded?.environment === environment ? loaded.data : undefined;
  async function load() {
    setBusy(true);
    setFailed(false);
    try {
      setLoaded({ environment, data: await privateJson(`organizations/${tenant}/entitlements?environment=${environment}`, entitlementSchema) });
    } catch { setFailed(true); }
    finally { setBusy(false); }
  }

  return <section className="feature-card">
    <h2>{t('API entitlements and measured usage')}</h2>
    <label>{t('API environment')}<select value={environment} disabled={busy} onChange={event => {
      setFailed(false); setEnvironment(event.target.value === 'LIVE' ? 'LIVE' : 'SANDBOX');
    }}><option value="LIVE">{t('Live')}</option><option value="SANDBOX">{t('Sandbox')}</option></select></label>
    <button disabled={busy} onClick={() => void load()}>{t('Load entitlements')}</button>
    {failed && <p role="alert">{t('Entitlements are unavailable.')}</p>}
    {data && <>
      <h3>{data.plan.name}</h3>
      <p>{data.subscriptionStatus === 'ACTIVE' ? t('Active') : data.subscriptionStatus === 'SUSPENDED' ? t('Suspended') : t('Ended')}</p>
      <p>{data.plan.dailyLimit} {t('requests per day')} · {data.plan.minuteLimit} {t('requests per minute')}</p>
      <ul>{data.plan.features.map(feature => <li key={feature}>{displayLabel(feature)}</li>)}</ul>
      <h3>{t('Closed daily usage')}</h3>
      {!data.closedUsage.length && <p>{t('No closed usage entries are available.')}</p>}
      <ul>{data.closedUsage.map(day => <li key={day.day}>{day.day} · {day.admittedRequests} {t('admitted requests')}</li>)}</ul>
    </>}
  </section>;
}
