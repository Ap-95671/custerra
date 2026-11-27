'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { z } from 'zod';
import { privateJson } from '../../lib/api/privateApi';
import { useLocale } from '../../lib/i18n/locale';

const types = ['ASSET_CREATED','ASSET_UPDATED','ASSET_REMOVED'] as const;
const eventLabels: Record<string,string> = {
  ASSET_CREATED: 'Asset added', ASSET_UPDATED: 'Asset updated', ASSET_REMOVED: 'Asset removed', TEST: 'Test event',
};
const stateLabels: Record<string,string> = {
  PENDING: 'Pending', VERIFIED: 'Verified', REVOKED: 'Revoked', LEASED: 'Sending', DELIVERED: 'Delivered',
  DEAD: 'Delivery failed', CANCELLED: 'Cancelled', TEMPORARY_HTTP: 'Temporary HTTP error', HTTP_REJECTED: 'HTTP response rejected',
  NETWORK_FAILED: 'Network unavailable', DESTINATION_BLOCKED: 'Destination blocked', KEY_UNAVAILABLE: 'Signing key unavailable',
  OUTCOME_UNKNOWN: 'Delivery interrupted', STARTED: 'Started',
};
const endpoint = z.object({ id:z.string().uuid(), destination:z.string(), state:z.enum(['PENDING','VERIFIED','REVOKED']),
  subscriptions:z.array(z.enum(types)), keyVersion:z.number() });
const overview = z.object({ enabled:z.boolean(), endpoints:z.array(endpoint) });
const challenge = z.object({ path:z.string(), token:z.string(), expiresAt:z.string() });
const receipt = z.object({ endpoint, secret:z.string(), challenge });
const rotation = z.object({ keyVersion:z.number(), secret:z.string() });
const verification = z.object({ verified:z.boolean(), status:z.string() });
const delivery = z.object({ id:z.string().uuid(), eventType:z.string(), state:z.string(), attempts:z.number(),
  replays:z.number(), createdAt:z.string(), availableAt:z.string() });
const attempt = z.object({ attempt:z.number(), startedAt:z.string(), result:z.string(), httpStatus:z.number().nullable() });
type Endpoint = z.infer<typeof endpoint>;

function Subscriptions({ values, name, t }: { values:readonly string[]; name:string; t:(key:string)=>string }) {
  return <fieldset><legend>{t('Subscribed events')}</legend>{types.map(type =>
    <label className="layer-toggle" key={type}><input type="checkbox" name={name} value={type} defaultChecked={values.includes(type)}/>
      {t(eventLabels[type])}</label>)}</fieldset>;
}

function WebhookPanel({ tenant }: { tenant:string }) {
  const { t, dateTime } = useLocale();
  const base = `organizations/${tenant}/developer/webhooks`;
  const [data,setData] = useState<z.infer<typeof overview>>();
  const [selected,setSelected] = useState('');
  const [busy,setBusy] = useState(false);
  const [notice,setNotice] = useState('');
  const [error,setError] = useState('');
  const [revealed,setRevealed] = useState<{ id:string; secret?:string; challenge?:z.infer<typeof challenge> }>();
  const [history,setHistory] = useState<z.infer<typeof delivery>[]>();
  const [attempts,setAttempts] = useState<{ id:string; rows:z.infer<typeof attempt>[] }>();
  const [confirm,setConfirm] = useState<'revoke'|'rotate'>();
  const testId=useRef<{ endpoint:string; value:string }|null>(null);
  const current=data?.endpoints.find(item=>item.id===selected);
  useEffect(() => {
    let mounted=true;
    void privateJson(base,overview).then(result=>{ if(mounted) setData(result); })
      .catch(failure=>{ if(mounted) setError(failure.message); });
    return ()=>{ mounted=false; };
  },[base]);

  function run(action:()=>Promise<void>) {
    setBusy(true); setError(''); setNotice('');
    void action().catch((failure:unknown)=>setError(failure instanceof Error?failure.message:'Could not complete the request.'))
      .finally(()=>setBusy(false));
  }
  async function refresh() { setData(await privateJson(base,overview)); }
  function choose(id:string) {
    setSelected(id); setHistory(undefined); setAttempts(undefined); setConfirm(undefined); setRevealed(undefined);
  }
  function register(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form=event.currentTarget;
    const fields=new FormData(form);
    run(async()=>{
      const created=await privateJson(base,receipt,'POST',{ destination:fields.get('destination'), subscriptions:fields.getAll('events') });
      choose(created.endpoint.id);
      setRevealed({id:created.endpoint.id,secret:created.secret,challenge:created.challenge});
      form.reset();
      await refresh();
    });
  }
  async function queueTest(item:Endpoint) {
    if(testId.current?.endpoint!==item.id) testId.current={endpoint:item.id,value:crypto.randomUUID()};
    await privateJson(`${base}/${item.id}/test`,z.object({id:z.string().uuid()}),'POST',{requestId:testId.current.value});
    testId.current=null;
    setNotice('Test event queued.');
    await loadHistory(item.id);
  }
  async function loadHistory(id:string) {
    setAttempts(undefined);
    setHistory(await privateJson(`${base}/${id}/deliveries`,z.array(delivery)));
  }

  return <>
    {!data && !error && <p role="status">{t('Loading webhook settings…')}</p>}
    {data && !data.enabled && <p>{t('Webhook delivery is disabled until a server operator configures approved hosts and a signing-key store.')}</p>}
    {error && <p role="alert">{t(error)}</p>}
    {(busy || notice) && <p role="status">{busy?t('Updating webhook settings…'):t(notice)}</p>}
    {data?.enabled && <form onSubmit={register}><fieldset disabled={busy || !!revealed}>
      <legend>{t('Register a destination')}</legend>
      <label>{t('HTTPS destination')}<input name="destination" type="url" required maxLength={400} autoComplete="off" /></label>
      <Subscriptions name="events" values={['ASSET_UPDATED']} t={t}/>
      <button>{t('Register webhook')}</button>
    </fieldset></form>}
    {!!data?.endpoints.length && <label>{t('Registered destination')}<select value={selected} disabled={busy} onChange={event=>choose(event.target.value)}>
      <option value="">{t('Choose a destination')}</option>
      {data.endpoints.map(item=><option key={item.id} value={item.id}>{t(stateLabels[item.state])} · {item.destination}</option>)}
    </select></label>}
    {revealed && <section className="secret-panel" aria-label={t('One-time webhook credentials')}>
      {revealed.secret && <><h3>{t('Signing secret')}</h3><p>{t('Copy the secret before closing this panel.')}</p><code>{revealed.secret}</code></>}
      {revealed.challenge && <><h3>{t('Ownership challenge')}</h3><p>{t('Serve the token as plain text from this path on the destination host.')}</p>
        <code>{revealed.challenge.path}</code><p><code>{revealed.challenge.token}</code></p><p>{dateTime(revealed.challenge.expiresAt)}</p></>}
      <button type="button" onClick={()=>setRevealed(undefined)}>{t('Done')}</button>
    </section>}
    {current?.state==='PENDING' && data?.enabled && <div className="feature-actions">
      <button disabled={busy} onClick={()=>run(async()=>{
        const outcome=await privateJson(`${base}/${current.id}/verify`,verification,'POST');
        if(outcome.verified) { setRevealed(previous=>previous?.secret?{id:previous.id,secret:previous.secret}:undefined); await refresh(); setNotice('Destination verified.'); }
        else setError(outcome.status==='EXPIRED'?'The ownership challenge expired. Request a new token.':'The destination did not return a valid ownership challenge.');
      })}>{t('Verify ownership')}</button>
      <button disabled={busy} onClick={()=>run(async()=>setRevealed({id:current.id,challenge:await privateJson(`${base}/${current.id}/challenge`,challenge,'POST')}))}>
        {t('New challenge')}
      </button>
    </div>}
    {current?.state==='VERIFIED' && data?.enabled && <>
      <form key={current.id+current.subscriptions.join()} onSubmit={event=>{
        event.preventDefault();
        const subscriptions=new FormData(event.currentTarget).getAll('update');
        run(async()=>{
          await privateJson(`${base}/${current.id}/subscriptions`,endpoint,'PATCH',{subscriptions});
          await refresh(); setNotice('Subscriptions saved.');
        });
      }}><fieldset disabled={busy}><Subscriptions name="update" values={current.subscriptions} t={t}/>
        <button>{t('Save subscriptions')}</button></fieldset></form>
      <div className="feature-actions">
        <button disabled={busy} onClick={()=>run(()=>queueTest(current))}>{t('Queue test event')}</button>
        <button disabled={busy} onClick={()=>setConfirm('rotate')}>{t('Rotate signing secret')}</button>
      </div>
    </>}
    {current && <div className="feature-actions">
      <button disabled={busy} onClick={()=>run(()=>loadHistory(current.id))}>{t('Load delivery history')}</button>
      {current.state!=='REVOKED' && <button disabled={busy} onClick={()=>setConfirm('revoke')}>{t('Revoke destination')}</button>}
    </div>}
    {current && confirm && <div className="confirmation-panel">
      <p>{t(confirm==='rotate'?'Future attempts will use the new secret.':'Pending deliveries to this destination will be cancelled.')}</p>
      <div className="feature-actions"><button disabled={busy} onClick={()=>run(async()=>{
        if(confirm==='rotate') {
          const issued=await privateJson(`${base}/${current.id}/rotate`,rotation,'POST');
          setRevealed({id:current.id,secret:issued.secret});
        } else {
          await privateJson(`${base}/${current.id}`,z.null(),'DELETE');
          setRevealed(undefined); setHistory(undefined); setAttempts(undefined);
        }
        setConfirm(undefined); await refresh();
      })}>{t(confirm==='rotate'?'Confirm rotation':'Confirm revocation')}</button>
      <button disabled={busy} onClick={()=>setConfirm(undefined)}>{t('Cancel')}</button></div>
    </div>}
    {current && history && <section>
      <h3>{t('Delivery history')}</h3>
      {history.length===0 ? <p>{t('There are no deliveries yet.')}</p> : <ul>{history.map(row=><li key={row.id}>
        <p>{t(eventLabels[row.eventType] ?? 'Organization event')} · {t(stateLabels[row.state] ?? 'Unavailable')} · {dateTime(row.createdAt)}</p>
        <div className="feature-actions">
          <button disabled={busy} onClick={()=>run(async()=>setAttempts({id:row.id,rows:await privateJson(
            `${base}/${current.id}/deliveries/${row.id}/attempts`,z.array(attempt))}))}>{t('View attempts')}</button>
          {data?.enabled && current.state==='VERIFIED' && row.state==='DEAD' && row.replays<3 && <button disabled={busy} onClick={()=>run(async()=>{
            await privateJson(`${base}/${current.id}/deliveries/${row.id}/replay`,z.null(),'POST'); await loadHistory(current.id);
          })}>{t('Retry delivery')}</button>}
        </div>
        {attempts?.id===row.id && (attempts.rows.length ? <ul>{attempts.rows.map(item=><li key={item.attempt}>
          {dateTime(item.startedAt)} · {t(stateLabels[item.result] ?? 'Unavailable')}{item.httpStatus!==null && ` · HTTP ${item.httpStatus}`}
        </li>)}</ul> : <p>{t('No attempt has started.')}</p>)}
      </li>)}</ul>}
    </section>}
  </>;
}

export default function OrganizationWebhooks({ tenant }: { tenant:string }) {
  const { t } = useLocale();
  const [open,setOpen]=useState(false);
  return <details className="feature-card" onToggle={event=>setOpen(event.currentTarget.open)}>
    <summary>{t('Organization webhooks')}</summary>
    {open && <WebhookPanel tenant={tenant}/>}
  </details>;
}
