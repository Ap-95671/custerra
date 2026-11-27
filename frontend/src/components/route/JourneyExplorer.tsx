"use client";
import { useLocale } from '../../lib/i18n/locale';
import { informationLabel } from '../../lib/maps/hazardLayers';
import { coverageLabel, displayLabel, noticeLabel, providerNote, reportedLabel } from '../../lib/utils/displayLabels';
import { formatTimestamp } from '../../lib/utils/dateUtils';
import { Fragment, useEffect, useState, type FormEvent } from 'react';
import { saveJourneyOffline, removeJourneyOffline } from '../../offline/cacheManager';
import { z } from 'zod';
import RoutePlanner from './RoutePlanner';
import Link from 'next/link';
import LoadingState from '../common/LoadingState';
import JourneyProgressPanel from './JourneyProgressPanel';
import dynamic from 'next/dynamic';
const JourneyAreaMap=dynamic(()=>import('./JourneyAreaMap'),{ssr:false});
import { SessionGate, useSession } from '../auth/SessionProvider';
import { api } from '../../lib/api/journeyApi';
import { assessmentSchema, journeySchema, noticesSchema, parsePoints, routeInputSchema, type Assessment, type Journey, type Notice } from '../../types/journey';
import { safeSourceUrl } from '../../types/hazard';
function AssessmentView({ data }: { data: Assessment }) {
  const groups = Object.groupBy(data.matches, match => match.event.hazardType ?? 'EARTHQUAKE');
  return <section aria-label="Route assessment"><h2>Hazard reports near the route</h2><p>{data.lengthKm.toFixed(1)} km assessed {formatTimestamp(data.assessedAt)}</p>
    <p>Data coverage: {coverageLabel(data.coverageStatus ?? (data.truncated ? 'TRUNCATED' : undefined))}</p>
    {data.truncated && <p role="status">Incomplete catalog coverage. Matching events may be missing; notices from truncated providers are withheld.</p>}
    <p>{data.explanation}</p>
    {data.providerStatuses?.map(source => <p key={source.provider}>{source.provider}: {coverageLabel(source.coverageStatus)}{source.retrievedAt && ` · retrieved ${formatTimestamp(source.retrievedAt)}`}{source.freshness === 'STALE' && ' · may be out of date'}{source.limitations.length > 0 && <><br/>{source.limitations.map(providerNote).join(' · ')}</>}</p>)}
    {data.matches.length > 0 && <><h3>Matching reports by hazard</h3>
    <ul>{Object.entries(groups).map(([hazard, matches]) => <li key={hazard}>{hazard === 'WILDFIRE' ? 'Thermal detections' : displayLabel(hazard)}: {matches?.length ?? 0}</li>)}</ul></>}
    {data.matches.length === 0 && <p>{data.coverageStatus === 'UNAVAILABLE' ? 'Hazard sources could not be checked.' : 'No reports matched the route filters in the retrieved data.'}</p>}
    {data.matches.length > 0 && <><h3>{data.matches.length} matching reports</h3><ul>{data.matches.map(match => <li key={`${match.event.source}:${match.event.externalId}`}>
      <a href={safeSourceUrl(match.event.sourceUrl)}>{match.event.title}</a> · {match.event.source === 'FIRMS' ? 'Thermal detection' : displayLabel(match.event.hazardType, 'Earthquake')} · {informationLabel(match.event.informationType ?? 'OBSERVED_EVENT')} · {match.event.source}<br/>
      {match.distanceKm.toFixed(1)} km from segment {match.segmentIndex + 1} · {formatTimestamp(match.event.startedAt)}
      {reportedLabel(match.event.severity) && ` · source severity: ${reportedLabel(match.event.severity)}`}
      {reportedLabel(match.event.confidence) && ` · source confidence: ${reportedLabel(match.event.confidence)}`}
      {match.event.sourceUpdatedAt && <div>Source updated {formatTimestamp(match.event.sourceUpdatedAt)}</div>}
      {match.event.retrievedAt && <div>Retrieved {formatTimestamp(match.event.retrievedAt)}</div>}
    </li>)}</ul></>}
    {data.sources?.map(source => <p key={source.id}><a href={safeSourceUrl(source.documentationUrl)}>{source.attribution}</a></p>)}
  </section>;
}
function JourneyWorkspace({ savedJourney }: { savedJourney: Journey | null }) {
  const { t } = useLocale();

  const { user } = useSession();
  const [journeys, setJourneys] = useState<Journey[]>([]); const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<Journey | null>(null); const [notices, setNotices] = useState<Notice[]>([]);
  const [noticePage, setNoticePage] = useState(0); const [preview, setPreview] = useState<Assessment | null>(null);
  const [offlineMessage, setOfflineMessage] = useState('');
  const [error, setError] = useState(''); const [busy, setBusy] = useState(true);
  const [monitoring, setMonitoring] = useState<{ schedulerEnabled: boolean; intervalMs: number } | null>(null);
  useEffect(() => { const controller = new AbortController();
    Promise.all([api('journeys', z.array(journeySchema), 'GET', undefined, controller.signal), api('journeys/monitoring', z.object({ schedulerEnabled: z.boolean(), intervalMs: z.number() }), 'GET', undefined, controller.signal)]).then(([items, config]) => { setJourneys(items); setMonitoring(config); if(savedJourney){setSelected(savedJourney);setNotices([]);setNoticePage(0);} }).catch(e => { if (!controller.signal.aborted) setError(e.message); }).finally(() => { if (!controller.signal.aborted) setBusy(false); });
    return () => controller.abort();
  }, [savedJourney]);
  async function run(action: () => Promise<void>) { setBusy(true); setError(''); setOfflineMessage(''); try { await action(); } catch (e) { setError(e instanceof z.ZodError ? 'Enter 2–20 valid coordinate pairs and check the corridor, lookback and magnitude limits.' : e instanceof Error ? e.message : 'Request failed.'); } finally { setBusy(false); } }
  async function list(next = page) { setJourneys(await api(`journeys?page=${next}`, z.array(journeySchema))); setPage(next); }
  async function select(journey: Journey) { setSelected(journey); setNotices([]); setNoticePage(0); setNotices(await api(`journeys/${journey.id}/notices`, noticesSchema)); }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); const f = new FormData(e.currentTarget); const action = (e.nativeEvent as SubmitEvent).submitter?.getAttribute('value');
    void run(async () => {
      const route = routeInputSchema.parse({ points: parsePoints(String(f.get('points'))), corridorKm: Number(f.get('corridor')), days: Number(f.get('days')), minMagnitude: Number(f.get('magnitude')) });
      if (action === 'save') { const saved = await api('journeys', journeySchema, 'POST', { name: f.get('name'), route }); await select(saved); await list(0); }
      else { setPreview(null); setPreview(await api('routes/assessment', assessmentSchema, 'POST', route)); }
    });
  }
  async function change(status: string) { if (selected) { await select(await api(`journeys/${selected.id}`, journeySchema, 'PATCH', { status })); await list(); } }
  return <><details><summary>Enter waypoints manually</summary><p>Enter 2–20 ordered waypoints. Segments follow the shortest great-circle path between points; they are not driving directions. Total length must be 0.001–900 km.</p>
    <form className="feature-card" onSubmit={submit}><fieldset disabled={busy}><legend>{t("Route geometry and observation filters")}</legend><label>{t("Journey name")}<input name="name" required maxLength={120}/></label><label>{t("Waypoints (latitude and longitude, one pair per line)")}<textarea name="points" rows={5} required placeholder={'32.24, 77.19\n32.30, 77.25'}/></label><div className="feature-fields"><label>Corridor width (km)<input name="corridor" type="number" min="1" max="100" defaultValue="25" required/></label><label>{t("Past days")}<input name="days" type="number" min="1" max="30" defaultValue="7" required/></label><label>Minimum magnitude<input name="magnitude" type="number" min="0" max="10" step="0.1" defaultValue="4" required/></label></div><div className="feature-actions"><button value="assess">Assess route</button><button value="save">Save paused journey</button></div></fieldset></form></details>
    {offlineMessage && <p role="status">{t(offlineMessage)}</p>}{busy && monitoring && <p role="status">Updating your journeys…</p>}{error && <p role="alert">{t(error)}</p>}{preview && <div className="feature-card"><AssessmentView data={preview}/></div>}
    <section className="feature-card"><h2>{t("Saved journeys")}</h2><p>{monitoring ? monitoring.schedulerEnabled ? `Scheduled checks run every ${monitoring.intervalMs / 60000} minutes for up to 10 due journeys at a time.` : 'Scheduled checks are off. Use Check now on an active journey.' : busy ? 'Checking monitoring availability…' : 'Couldn’t check scheduled monitoring.'}</p><p>Journeys are private to your signed-in account. Start a journey to check for changes. The first successful check sets a reference point for each source. Later checks flag new or updated reports. Complete queries can identify evidence that no longer matches; partial feeds cannot confirm disappearance. Push delivery depends on your notification preferences and server configuration; receipt is not guaranteed.</p><div className="feature-actions"><button disabled={busy} onClick={() => void run(() => list())}>{t("Reload journeys")}</button><button disabled={busy || page === 0} onClick={() => void run(() => list(page-1))}>{t("Previous journeys")}</button><button disabled={busy || journeys.length < 50} onClick={() => void run(() => list(page+1))}>{t("Next journeys")}</button></div><ul className="journey-list">{journeys.map(j => <li key={j.id}><button disabled={busy} onClick={() => void run(() => select(j))}><strong>{j.name}</strong><span>{displayLabel(j.status)}</span></button></li>)}</ul>{busy && !monitoring && <LoadingState message="Loading saved journeys…"/>}{!busy && !error && journeys.length === 0 && <p>No saved journeys on this page.</p>}</section>
    {selected && <section className="feature-card journey-detail" aria-label="Selected journey"><h2>{selected.name}</h2><p>Status: {displayLabel(selected.status)} · corridor {selected.route.corridorKm} km · magnitude ≥ {selected.route.minMagnitude} · past {selected.route.days} days</p>{selected.generatedGeometry && <p>{selected.generatedGeometry.originName} → {selected.generatedGeometry.destinationName}</p>}<section className="journey-monitoring" aria-label="Journey monitoring controls">
      <div className="journey-monitoring-times"><h3>{t("Evidence checks")}</h3><p>Last attempt: {selected.lastAttemptAt ? formatTimestamp(selected.lastAttemptAt) : 'Never'}<br/>Last complete check: {selected.lastCheckedAt ? formatTimestamp(selected.lastCheckedAt) : 'No complete check yet'}</p>{selected.providerCheckpoints?.map(checkpoint => <p key={checkpoint.provider}>{checkpoint.provider} last successful evidence check: {formatTimestamp(checkpoint.lastSuccessfulCheck)}</p>)}{selected.lastError && <p role="alert">Check status: {displayLabel(selected.lastError)}. Previous evidence may be out of date.</p>}</div>
      <div className="feature-actions"><button disabled={busy || ['COMPLETED','CANCELLED'].includes(selected.status)} onClick={() => void run(() => change(selected.status === 'ACTIVE' ? 'PAUSED' : 'ACTIVE'))}>{t(selected.status === 'ACTIVE' ? 'Pause journey' : selected.generatedGeometry ? 'Start Journey' : 'Activate journey')}</button><button disabled={busy || selected.status !== 'ACTIVE'} onClick={() => void run(async () => { await select(await api(`journeys/${selected.id}/check`, journeySchema, 'POST')); await list(); })}>{t("Check now")}</button></div>
    </section>
    <Fragment key={selected.id}>
      <JourneyAreaMap journey={selected}/>
      <JourneyProgressPanel journey={selected} onChange={setSelected}/>
    </Fragment><details><summary>Saved coordinates ({selected.route.points.length})</summary><p>Showing up to the first 100 points.</p><ol>{selected.route.points.slice(0,100).map((point, index) => <li key={index}>{point.latitude}, {point.longitude}</li>)}</ol></details><div className="feature-actions"><button disabled={busy || ['COMPLETED','CANCELLED'].includes(selected.status)} onClick={()=>void run(()=>change('COMPLETED'))}>Complete Journey</button><button disabled={busy || ['COMPLETED','CANCELLED'].includes(selected.status)} onClick={()=>void run(()=>change('CANCELLED'))}>Cancel Journey</button><button disabled={busy} onClick={() => void run(async () => { await api(`journeys/${selected.id}`, z.null(), 'DELETE'); try { removeJourneyOffline(selected.id); } catch { setOfflineMessage('Journey deleted on server, but its offline copy could not be removed. Clear it on the Offline copies page.'); } setSelected(null); setNotices([]); await list(); })}>Delete saved journey</button></div>
    <p>Save a read-only copy of this journey, its assessment and the latest 50 notices on this browser for up to seven days. Copies may be out of date and are visible to anyone using this browser profile, including after session expiry. Signing out or switching accounts removes local journey copies.</p><button disabled={busy} onClick={() => void run(async () => { const fresh = await api(`journeys/${selected.id}`, journeySchema); const latest = await api(`journeys/${selected.id}/notices`, noticesSchema); await saveJourneyOffline(user?.id, fresh, latest); setOfflineMessage('Offline copy saved. Open Offline copies to review it before departure.'); })}>{t("Save offline copy")}</button>
    {selected.assessment && <AssessmentView data={selected.assessment}/>}<h3 className="timeline-heading">Informational notices</h3>{notices.length === 0 && <p>No notices on this page. This does not establish safe travel conditions.</p>}<ul>{notices.map(n => <li key={n.id}><a href={safeSourceUrl(n.evidence.event.sourceUrl)}>{n.evidence.event.title}</a> · {noticeLabel(n.type)} · {n.evidence.event.source} · {informationLabel(n.evidence.event.informationType ?? 'OBSERVED_EVENT')} · {formatTimestamp(n.createdAt)}<p>{n.explanation}</p></li>)}</ul><div className="feature-actions"><button disabled={busy || noticePage === 0} onClick={() => void run(async () => { setNotices(await api(`journeys/${selected.id}/notices?page=${noticePage-1}`, noticesSchema)); setNoticePage(noticePage-1); })}>Previous notices</button><button disabled={busy || notices.length < 50} onClick={() => void run(async () => { setNotices(await api(`journeys/${selected.id}/notices?page=${noticePage+1}`, noticesSchema)); setNoticePage(noticePage+1); })}>Next notices</button></div></section>}
    <p>Monitoring covers USGS observations, FIRMS thermal anomalies and GDACS advisories near stored route segments. It uses reported hazard points, not affected-area intersection. An explicitly shared recent position can limit checks to remaining segments; otherwise the full route is monitored. Fixed lookback windows, provider outages and feed revisions can miss changes.</p>
  </>;
}
export default function JourneyExplorer({ journeysOnly = false }: { journeysOnly?: boolean }) {
  const { t } = useLocale();

  const [saved, setSaved] = useState<{ owner: string; journey: Journey } | null>(null);
  const { user } = useSession();
  const savedJourney = saved && saved.owner === user?.id ? saved.journey : null;
  return <div className="app-shell"><main className="feature-page"><div className="page-heading"><div><h1>{t(journeysOnly ? 'Journeys' : 'Route planner')}</h1></div><Link className="button" href={journeysOnly ? '/routes' : '/journeys'}>{t(journeysOnly ? 'Plan a route' : 'Open journeys')}</Link></div>{!journeysOnly && <RoutePlanner key={user?.id ?? 'guest'} onSaved={journey => { if (user) setSaved({ owner: user.id, journey }); }}/>}<SessionGate><JourneyWorkspace savedJourney={savedJourney}/></SessionGate></main></div>;
}
