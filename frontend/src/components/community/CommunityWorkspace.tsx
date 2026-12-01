'use client';

import dynamic from 'next/dynamic';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { z } from 'zod';
import { privateJson, privateRequest } from '../../lib/api/privateApi';
import { useLocale } from '../../lib/i18n/locale';
import { SessionGate } from '../auth/SessionProvider';
const Picker = dynamic(() => import('../map/CoordinatePicker'), { ssr: false });
const category = z.enum(['FLOOD', 'WILDFIRE', 'EARTHQUAKE', 'LANDSLIDE', 'SEVERE_WEATHER', 'VOLCANO', 'OTHER']);
const categories = { FLOOD: 'Flood', WILDFIRE: 'Wildfire', EARTHQUAKE: 'Earthquake', LANDSLIDE: 'Landslide', SEVERE_WEATHER: 'Severe weather', VOLCANO: 'Volcanic activity', OTHER: 'Other hazard' };
const states: Record<string, string> = { PENDING: 'Awaiting review', VERIFIED: 'Community verified', REJECTED: 'Rejected', WITHDRAWN: 'Withdrawn', SUBMITTED: 'Submitted', EDITED: 'Edited', FLAGGED: 'Flagged' };
const flagLabels: Record<string, string> = { PERSONAL_INFORMATION: 'Personal information', MISLEADING: 'Misleading content', SPAM: 'Spam', OTHER: 'Other concern' };
const brief = z.object({ id: z.string().uuid(), category, latitude: z.number(), longitude: z.number(), observedAt: z.string() });
const reportSchema = brief.extend({
  description: z.string(), status: z.string(), revision: z.number(), updatedAt: z.string(), photo: z.boolean(), flags: z.number(), possibleDuplicates: z.number(),
});
const historySchema = z.array(z.object({ action: z.string(), revision: z.number(), occurredAt: z.string(), reason: z.string().nullable() }));
const flagsSchema = z.array(z.object({ reason: z.string(), createdAt: z.string(), resolved: z.boolean() }));
type Report = z.infer<typeof reportSchema>;
type View = 'observations' | 'reports' | 'moderation';
type Run = (task: () => Promise<void>) => void;

function toLocalField(value: string) {
  const date = new Date(value);
  return new Date(date.valueOf() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

async function photoPayload(file: File | null) {
  if (!file?.size) return undefined;
  if (file.size > 500_000) throw new Error('Choose a JPEG or PNG image under 500 KB.');
  const bytes = new Uint8Array(await file.arrayBuffer());
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function ReportForm({ report, busy, done, run }: { report?: Report; busy: boolean; done: () => Promise<void>; run: Run }) {
  const [latitude, setLatitude] = useState(report?.latitude.toString() ?? '');
  const [longitude, setLongitude] = useState(report?.longitude.toString() ?? '');
  const point = latitude === '' || longitude === '' ? null : { latitude: Number(latitude), longitude: Number(longitude) };
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    run(async () => {
      const photo = await photoPayload(fields.get('photo') as File | null);
      const payload = {
        category: fields.get('category'), latitude: Number(latitude), longitude: Number(longitude),
        observedAt: new Date(String(fields.get('observed'))).toISOString(), description: fields.get('description'),
        photo, removePhoto: fields.get('removePhoto') === 'on', revision: report?.revision,
      };
      if (report) await privateJson(`community/reports/${report.id}`, z.null(), 'PUT', payload);
      else await privateJson('community/reports', z.object({ id: z.string().uuid() }), 'POST', payload);
      form.reset();
      setLatitude('');
      setLongitude('');
      await done();
    });
  }
  return <form className="feature-card" onSubmit={save}>
    <h2>{report ? 'Edit your observation' : 'Report an observation'}</h2>
    <p>Verified reports show an approximate location, category and time. Only you and moderators can view the exact location, description and photo. Avoid names, addresses, faces and vehicle plates.</p>
    <fieldset disabled={busy}>
      <label>Hazard category<select name="category" required defaultValue={report?.category ?? ''}><option value="">Choose a category</option>{category.options.map(value => <option key={value} value={value}>{categories[value]}</option>)}</select></label>
      <Picker point={point} onPick={value => { setLatitude(String(value.latitude)); setLongitude(String(value.longitude)); }} />
      <div className="field-pair"><label>Latitude<input type="number" step="any" min={-90} max={90} required value={latitude} onChange={event => setLatitude(event.target.value)} /></label>
        <label>Longitude<input type="number" step="any" min={-180} max={180} required value={longitude} onChange={event => setLongitude(event.target.value)} /></label></div>
      <label>Local observation date and time<input name="observed" type="datetime-local" required defaultValue={report ? toLocalField(report.observedAt) : undefined} /></label>
      <label>Description<textarea name="description" required minLength={10} maxLength={1200} rows={4} defaultValue={report?.description} /></label>
      <label>Optional JPEG or PNG photo (up to 500 KB)<input type="file" name="photo" accept="image/png,image/jpeg" /></label>
      {report?.photo && <label><input type="checkbox" name="removePhoto" />Remove existing photo</label>}
      <button>{report ? 'Submit edit for review' : 'Send for moderation'}</button>
    </fieldset>
  </form>;
}

function PrivatePhoto({ url }: { url: string }) {
  useEffect(() => () => URL.revokeObjectURL(url), [url]);
  // The object URL points to a bounded server-decoded image and cannot be optimized on the server.
  return <img className="community-photo" src={url} alt="Scene submitted with the observation" />;
}

function Panel() {
  const { dateTime, t } = useLocale();
  const [view, setView] = useState<View>('observations');
  const [page, setPage] = useState(0);
  const [observationCategory, setObservationCategory] = useState('');
  const [workload, setWorkload] = useState<{ pending: number; openConcerns: number; oldestPendingAt: string | null }>();
  const [publicRows, setPublicRows] = useState<z.infer<typeof brief>[]>([]);
  const [reports, setReports] = useState<Report[]>([]);
  const [moderator, setModerator] = useState(false);
  const [edit, setEdit] = useState<Report>();
  const [newReport, setNewReport] = useState(false);
  const [expanded, setExpanded] = useState<string>();
  const [photo, setPhoto] = useState<string>();
  const [history, setHistory] = useState<z.infer<typeof historySchema>>();
  const [flags, setFlags] = useState<z.infer<typeof flagsSchema>>();
  const [withdraw, setWithdraw] = useState<string>();
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');

  const load = useCallback(async (nextView: View, nextPage: number) => {
    if (nextView === 'observations') {
      const category = observationCategory ? '&category=' + encodeURIComponent(observationCategory) : '';
      setPublicRows(await privateJson(`community/observations?page=${nextPage}${category}`, z.array(brief)));
    } else setReports(await privateJson(`community/${nextView}?page=${nextPage}`, z.array(reportSchema)));
  }, [observationCategory]);

  useEffect(() => {
    if (view !== 'moderation') return;
    let active = true;
    void privateJson('community/moderation/workload', z.object({
      pending: z.number().int(), openConcerns: z.number().int(), oldestPendingAt: z.string().nullable(),
    })).then(value => { if (active) setWorkload(value); }).catch(() => {});
    return () => { active = false; };
  }, [view, page]);

  useEffect(() => {
    let active = true;
    Promise.all([privateJson('community/observations?page=0', z.array(brief)), privateJson('community/capabilities', z.object({ moderator: z.boolean() }))])
      .then(([rows, capabilities]) => { if (active) { setPublicRows(rows); setModerator(capabilities.moderator); } })
      .catch(failure => { if (active) setError(failure.message); })
      .finally(() => { if (active) setBusy(false); });
    return () => { active = false; };
  }, []);

  const run: Run = task => {
    setBusy(true);
    setError('');
    setStatus('');
    void task().catch(failure => { setError(failure instanceof Error ? failure.message : 'Community request failed.'); })
      .finally(() => setBusy(false));
  };

  function navigate(next: View, index = 0) {
    run(async () => {
      await load(next, index);
      setView(next);
      setPage(index);
      setExpanded(undefined);
      setEdit(undefined);
      setNewReport(false);
      setHistory(undefined);
      setFlags(undefined);
      setPhoto(undefined);
    });
  }

  async function saved() {
    await load('reports', 0);
    setPage(0);
    setView('reports');
    setEdit(undefined);
    setNewReport(false);
    setStatus('Observation submitted for review.');
  }

  function inspect(report: Report) {
    run(async () => {
      setExpanded(report.id);
      setPhoto(undefined);
      setHistory(await privateJson(`community/${view}/${report.id}/history`, historySchema));
      if (view === 'moderation') setFlags(await privateJson(`community/moderation/${report.id}/flags`, flagsSchema));
    });
  }

  return <>
    <p>Community observations come from members and are reviewed separately from official warnings. Use local authorities for emergency decisions.</p>
    <nav className="feature-actions" aria-label="Community reporting">
      <button disabled={busy} aria-pressed={view === 'observations'} onClick={() => navigate('observations')}>Verified observations</button>
      <button disabled={busy} aria-pressed={view === 'reports'} onClick={() => navigate('reports')}>My reports</button>
      {moderator && <button disabled={busy} aria-pressed={view === 'moderation'} onClick={() => navigate('moderation')}>Moderation queue</button>}
      {view !== 'moderation' && <button disabled={busy} className="primary" onClick={() => { setEdit(undefined); setNewReport(!newReport); }}>{newReport ? 'Close report form' : 'Report a hazard'}</button>}
    </nav>
    {busy && <p role="status">Updating community reports…</p>}
    {status && <p role="status" className="notice">{status}</p>}
    {error && <p role="alert" className="error">{error}</p>}
    {(newReport || edit) && <ReportForm key={edit?.id ?? 'new'} report={edit} busy={busy} run={run} done={saved} />}
    {view === 'moderation' && workload && <section className="feature-card">
      <h2>{t('Moderation workload')}</h2>
      <dl>
        <div><dt>{t('Pending reports')}</dt><dd>{workload.pending}</dd></div>
        <div><dt>{t('Open concerns')}</dt><dd>{workload.openConcerns}</dd></div>
        {workload.oldestPendingAt && <div><dt>{t('Oldest pending report')}</dt><dd>{dateTime(workload.oldestPendingAt)}</dd></div>}
      </dl>
    </section>}
    {view === 'observations' ? <section aria-label="Verified community observations">
      <h2>Verified community observations</h2>
      <form onSubmit={event => { event.preventDefault(); navigate('observations'); }}>
        <label>{t('Observation category')}<select value={observationCategory} disabled={busy} onChange={event => setObservationCategory(event.target.value)}>
          <option value="">{t('All categories')}</option>
          {category.options.map(value => <option value={value} key={value}>{categories[value]}</option>)}
        </select></label>
        <button disabled={busy}>{t('Filter observations')}</button>
      </form>
      {!busy && !publicRows.length && <p>No verified community observations on this page.</p>}
      {publicRows.map(row => <article key={row.id} className="feature-card community-observation"><h3>{categories[row.category]}</h3>
        <p>{dateTime(row.observedAt)} · Approximate location {row.latitude.toFixed(2)}°, {row.longitude.toFixed(2)}°</p>
        <details><summary>Report a concern</summary><form onSubmit={event => {
          event.preventDefault();
          const reason = new FormData(event.currentTarget).get('reason');
          run(async () => {
            await privateJson(`community/reports/${row.id}/flags`, z.null(), 'POST', { reason });
            setStatus('Concern submitted to moderators.');
          });
        }}><label>Reason<select name="reason">{Object.entries(flagLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label><button disabled={busy}>Send concern</button></form></details>
      </article>)}
    </section> : <section aria-label={view === 'reports' ? 'Your report history' : 'Moderation queue'}>
      <h2>{view === 'reports' ? 'Your report history' : 'Moderation queue'}</h2>
      {!busy && !reports.length && <p>{view === 'reports' ? 'You have no reports on this page.' : 'There are no reports awaiting review on this page.'}</p>}
      {reports.map(row => <article className="feature-card community-observation" key={row.id}>
        <h3>{categories[row.category]}</h3>
        <p>{states[row.status]} · {dateTime(row.observedAt)} · {row.latitude.toFixed(5)}°, {row.longitude.toFixed(5)}°</p>
        <p className="source-verbatim">{row.description}</p>
        {view === 'moderation' && <p>{row.possibleDuplicates} possible duplicates in the same approximate cell and time window · {row.flags} open concerns</p>}
        <div className="feature-actions">
          <button disabled={busy} onClick={() => inspect(row)}>Review history</button>
          {row.photo && <button disabled={busy} onClick={() => run(async () => {
            const response = await privateRequest(`community/reports/${row.id}/image`);
            if (!response.ok || !response.headers.get('content-type')?.includes('image/png')) throw new Error('The photo is unavailable.');
            setHistory(undefined);
            setFlags(undefined);
            setExpanded(row.id);
            setPhoto(URL.createObjectURL(await response.blob()));
          })}>View photo</button>}
          {view === 'reports' && row.status !== 'WITHDRAWN' && <>
            <button disabled={busy} onClick={() => { setNewReport(false); setEdit(row); }}>Edit report</button>
            <button disabled={busy} onClick={() => setWithdraw(row.id)}>Withdraw</button>
          </>}
        </div>
        {withdraw === row.id && <div className="feature-actions"><button disabled={busy} onClick={() => run(async () => {
          await privateJson(`community/reports/${row.id}`, z.null(), 'DELETE');
          setWithdraw(undefined);
          setExpanded(undefined);
          setPhoto(undefined);
          setEdit(undefined);
          await load('reports', page);
          setStatus('Report withdrawn.');
        })}>Confirm withdrawal</button><button onClick={() => setWithdraw(undefined)}>{t("Cancel")}</button></div>}
        {expanded === row.id && <>
          {photo && <PrivatePhoto url={photo} key={photo} />}
          {history && <ul>{history.map((item, index) => <li key={index}>{dateTime(item.occurredAt)} · {states[item.action]}{item.reason ? ` · ${item.reason}` : ''}</li>)}</ul>}
          {flags && flags.length > 0 && <ul aria-label="Abuse reports">{flags.map((flag, index) => <li key={index}>{dateTime(flag.createdAt)} · {flagLabels[flag.reason]}{flag.resolved && ' · Resolved'}</li>)}</ul>}
        </>}
        {view === 'moderation' && <form onSubmit={event => {
          event.preventDefault();
          const fields = new FormData(event.currentTarget);
          run(async () => {
            await privateJson(`community/moderation/${row.id}`, z.null(), 'POST', { revision: row.revision, status: fields.get('decision'), reason: fields.get('reason') });
            setExpanded(undefined);
            setPhoto(undefined);
            await load('moderation', page);
            setStatus('Moderation decision recorded.');
          });
        }}><fieldset disabled={busy}>
          <label>Decision<select name="decision"><option value="VERIFIED">Verify community observation</option><option value="REJECTED">Reject and remove from public list</option></select></label>
          <label>Reason<textarea name="reason" required maxLength={400} rows={2} /></label>
          <button>Record decision</button>
        </fieldset></form>}
      </article>)}
    </section>}
    <div className="feature-actions">
      <button disabled={busy || page === 0} onClick={() => navigate(view, page - 1)}>Previous page</button>
      <button disabled={busy || page >= 100 || (view === 'observations' ? publicRows : reports).length < 25} onClick={() => navigate(view, page + 1)}>Next page</button>
    </div>
  </>;
}

export default function CommunityWorkspace() {
  const { t } = useLocale();
  return <main className="feature-page community-workspace"><div className="page-heading"><h1>{t('Community reports')}</h1></div><SessionGate><Panel /></SessionGate></main>;
}
