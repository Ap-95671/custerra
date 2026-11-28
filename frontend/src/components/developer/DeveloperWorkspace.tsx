'use client';
import { useLocale } from '../../lib/i18n/locale';
import { formatTimestamp } from '../../lib/utils/dateUtils';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { z } from 'zod';
import { api } from '../../lib/api/journeyApi';
import { SessionGate } from '../auth/SessionProvider';
import Icon from '../common/Icon';
import ApiExplorer from './ApiExplorer';
const scopes = ['nearby','location','route'] as const;
const clientSchema = z.object({ id:z.string().uuid(), name:z.string(), suffix:z.string(), createdAt:z.string(), expiresAt:z.string(), revokedAt:z.string().nullable(), lastUsedAt:z.string().nullable(), scopes:z.array(z.enum(scopes)) });
const usageSchema = z.object({ organizationId:z.string().uuid().nullable(), plan:z.string(), dailyLimit:z.number(), minuteLimit:z.number(), requestsToday:z.number() });
const issuedSchema = z.object({ id:z.string().uuid(), apiKey:z.string(), expiresAt:z.string() });
const historySchema = z.array(z.object({id:z.string().uuid(),admittedAt:z.string(),operation:z.enum(scopes),status:z.number().nullable(),
  durationMs:z.number().nullable(),keySuffix:z.string()}));
function DeveloperContent({ base = 'developer', organization = false, sandbox = false }: { base?: string; organization?: boolean; sandbox?: boolean }) {
  const { t,dateTime } = useLocale();
  const path = useCallback((part:string) => `${base}/${part}${sandbox?'?environment=SANDBOX':''}`,[base,sandbox]);
  const [history,setHistory] = useState<z.infer<typeof historySchema>>();

  const [clients,setClients] = useState<z.infer<typeof clientSchema>[]>([]); const [usage,setUsage] = useState<z.infer<typeof usageSchema>|null>(null);
  const [issued,setIssued] = useState<z.infer<typeof issuedSchema>|null>(null); const [busy,setBusy] = useState(true); const [error,setError] = useState('');
  const [confirmation,setConfirmation] = useState<{id:string;action:'rotate'|'revoke'}|null>(null);
  const confirmationHeading = useRef<HTMLHeadingElement>(null);
  const confirmationTrigger = useRef<HTMLButtonElement>(null);
  function dismissConfirmation() {
    setConfirmation(null);
    confirmationTrigger.current?.focus();
  }
  useEffect(() => {
    if (!confirmation) return;
    confirmationHeading.current?.focus();
  }, [confirmation]);
  useEffect(() => {
    if (!confirmation || busy) return;
    function handleEscape(event: KeyboardEvent) {
      if (event.key !== 'Escape') return;
      setConfirmation(null);
      confirmationTrigger.current?.focus();
    }
    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [confirmation, busy]);
  const [selectedScopes,setSelectedScopes] = useState<string[]>(['nearby']);
  const load = useCallback((signal?:AbortSignal) => Promise.all([
    api(path('clients'),z.array(clientSchema),'GET',undefined,signal),api(path('usage'),usageSchema,'GET',undefined,signal),
  ]),[path]);
  async function refresh() { const [list,current] = await load(); setClients(list); setUsage(current); }
  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal).then(([list,current]) => {
      if(!controller.signal.aborted) { setClients(list); setUsage(current); }
    }).catch(e=>{if(!controller.signal.aborted)setError(e.message);}).finally(()=>{if(!controller.signal.aborted)setBusy(false);});
    return () => controller.abort();
  },[load]);
  async function run(action:()=>Promise<void>) { setBusy(true);setError('');try{await action();}catch(e){setError(e instanceof Error?e.message:'Credential request failed.');}finally{setBusy(false);} }
  function create(e:FormEvent<HTMLFormElement>) { e.preventDefault(); const form=e.currentTarget; const name=String(new FormData(form).get('name')); void run(async()=>{setIssued(null);const key=await api(path('clients'),issuedSchema,'POST',{name,scopes:selectedScopes});setIssued(key);form.reset();await refresh();}); }
  return <><div className="developer-summary"><section className="feature-card"><h2>{t("API access")}</h2>{sandbox
    ? <p>{t('Sandbox keys access synthetic fixtures at /api/v1/sandbox. They use a separate usage quota.')}</p>
    : organization
    ? <p>{t('Workspace administrators manage these credentials. A key issued by an administrator is revoked when that role is removed.')}</p>
    : <p>USGS nearby observations, experimental location activity and supplied-route exposure. Personal journeys and history are not accessible with these keys.</p>}
    <a className="text-link" href="https://github.com/Ap-95671/custerra/blob/release/v2-candidate/docs/b2b-api.md" target="_blank" rel="noreferrer">API documentation <Icon name="external" size={14}/></a></section><section className="feature-card" aria-label="API usage"><h2>Usage today (UTC)</h2>{usage ? <><div className="usage-number">{usage.requestsToday}<small> / {usage.dailyLimit} requests</small></div><progress max={usage.dailyLimit} value={usage.requestsToday} aria-label="Daily API usage"/><p>{usage.plan} plan · {usage.minuteLimit} requests/minute<br/>Shared across {organization ? 'this workspace’s keys' : 'your personal keys'}.</p></> : <p>{busy?'Loading usage…':'Usage unavailable.'}</p>}</section></div>
    {error && <p className="error" role="alert">{t(error)}</p>}{busy && <p role="status">Updating developer workspace…</p>}
    {issued && <section className="secret-panel" aria-label="One-time API key"><h2>{t("Save your new API key")}</h2><p>Copy this key before closing. You can’t retrieve it again.</p><code>{issued.apiKey}</code><p>{t("Expires")} {formatTimestamp(issued.expiresAt)}</p><button onClick={()=>setIssued(null)}>{t("Done")}</button></section>}
    <form className="feature-card" onSubmit={create}><fieldset disabled={busy || !!issued}><legend>{t("Create an API key")}</legend><div className="feature-fields"><label>{t("Key name")}<input name="name" required maxLength={80} placeholder="My integration"/></label><div><p className="field-label">Allowed operations</p><div className="scope-options">{scopes.map(scope=><label key={scope}><input type="checkbox" checked={selectedScopes.includes(scope)} onChange={e=>setSelectedScopes(e.target.checked?[...selectedScopes,scope]:selectedScopes.filter(s=>s!==scope))}/>{scope}</label>)}</div></div></div><button className="primary" disabled={!selectedScopes.length}>Create key</button></fieldset></form>
    <section className="feature-card"><div className="section-heading"><h2>{t("API credentials")}</h2><button disabled={busy} onClick={()=>void run(()=>refresh())}>{t("Refresh credentials")}</button></div><p>Up to five active keys. Rotation immediately revokes the old credential.</p>{
      // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- This horizontal scroll region needs keyboard focus.
      <div className="data-table-wrap" role="region" aria-label="API keys table" tabIndex={0}><table className="data-table"><thead><tr><th>Name / suffix</th><th>Scopes</th><th>Expires / state</th><th>Actions</th></tr></thead><tbody>{clients.map(client=><tr key={client.id}><td>{client.name}<small>•••• {client.suffix}</small></td><td>{client.scopes.join(', ')}</td><td>{client.expiresAt.slice(0,10)}<small>{client.revokedAt?'Revoked' : 'Not revoked'}</small></td><td>{!client.revokedAt && <div className="feature-actions"><button disabled={busy || !!issued} onClick={event=>{confirmationTrigger.current=event.currentTarget;setConfirmation({id:client.id,action:'rotate'});}}>Rotate</button><button disabled={busy || !!issued} onClick={event=>{confirmationTrigger.current=event.currentTarget;setConfirmation({id:client.id,action:'revoke'});}}>Revoke</button></div>}</td></tr>)}</tbody></table></div>}{!clients.length && !busy && <p className="empty">No API keys yet.</p>}</section>
    {organization && <section className="feature-card"><h2>{t('Request history')}</h2>
      <button disabled={busy} onClick={()=>void run(async()=>setHistory(await api(path('history'),historySchema)))}>{t('Load recent requests')}</button>
      {history && (history.length ? <ul>{history.map(row=><li key={row.id}>{dateTime(row.admittedAt)} · {t(
        {nearby:'Nearby hazards',location:'Location assessment',route:'Route assessment'}[row.operation])} · {row.status===null?t('Pending'):row.status}
        {row.durationMs!==null && ` · ${row.durationMs} ms`} · •••• {row.keySuffix}
      </li>)}</ul> : <p>{t('No requests in this environment.')}</p>)}
    </section>}
    {!organization && <ApiExplorer/>}
    {confirmation && <section className="confirmation-panel" role="alertdialog" aria-modal="false" aria-labelledby="confirm-key"><h2 id="confirm-key" ref={confirmationHeading} tabIndex={-1}>{confirmation.action === 'rotate'?'Rotate this credential?':'Revoke this credential?'}</h2><p>Requests using the current key will stop working immediately.</p><div className="feature-actions"><button disabled={busy} onClick={()=>void run(async()=>{setIssued(null);if(confirmation.action==='rotate')setIssued(await api(path(`clients/${confirmation.id}/rotate`),issuedSchema,'POST'));else await api(path(`clients/${confirmation.id}`),z.null(),'DELETE');setConfirmation(null);await refresh();})}>Confirm {confirmation.action}</button><button disabled={busy} onClick={dismissConfirmation}>Keep current key</button></div></section>}
  </>;
}
export function OrganizationDeveloperAccess({ tenant }: { tenant: string }) {
  const { t } = useLocale();
  const [open, setOpen] = useState(false);
  const [environment,setEnvironment] = useState('live');
  return <details className="feature-card" onToggle={event => setOpen(event.currentTarget.open)}>
    <summary>{t('Organization API keys')}</summary>
    {open && <><label>{t('Credential environment')}<select value={environment} onChange={event=>setEnvironment(event.target.value)}>
      <option value="live">{t('Live API')}</option><option value="sandbox">{t('Synthetic sandbox')}</option>
    </select></label><DeveloperContent key={environment} base={`organizations/${tenant}/developer`} organization sandbox={environment==='sandbox'}/></>}
  </details>;
}
export default function DeveloperWorkspace() {
  const { t } = useLocale();
 return <main className="feature-page"><div className="page-heading"><div><h1>{t("Developer API")}</h1></div><a className="button" href="/developer/widgets">{t("Public widgets")}</a></div><SessionGate><DeveloperContent/></SessionGate></main>; }
