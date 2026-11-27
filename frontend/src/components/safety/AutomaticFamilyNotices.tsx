'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { z } from 'zod';
import { privateJson } from '../../lib/api/privateApi';
import { useLocale } from '../../lib/i18n/locale';
import { safeSourceUrl } from '../../types/hazard';

const uuid = z.string().uuid();
const grant = z.object({ id: uuid, contactId: uuid, journeyId: uuid, expiresAt: z.string() });
const delivery = z.array(z.object({ updatedAt: z.string(), state: z.string(), attempts: z.number() }));
const overview = z.object({
  grants: z.array(grant),
  preferences: z.array(z.object({ contactId: uuid, receive: z.boolean(), push: z.boolean() })),
  inbox: z.array(z.object({ id: uuid, contactId: uuid, createdAt: z.string(), acknowledgedAt: z.string().nullable(),
    hazard: z.string(), title: z.string(), source: z.string(), sourceUrl: z.string().nullable() })),
});
const journeyList = z.array(z.object({ id: uuid, name: z.string(), status: z.string() }));
const states: Record<string, string> = {
  PENDING: 'Queued', SENDING: 'Sending', SENT: 'Accepted by push provider', FAILED: 'Delivery failed',
  CANCELLED: 'Cancelled', UNCERTAIN: 'Delivery outcome unknown',
};
const root = 'family/automatic';

export function AutomaticFamilyNotices({ contacts }: { contacts: { id: string; username: string }[] }) {
  const { dateTime, t } = useLocale();
  const [data, setData] = useState<z.infer<typeof overview>>();
  const [journeys, setJourneys] = useState<z.infer<typeof journeyList>>();
  const [history, setHistory] = useState<{ id: string; rows: z.infer<typeof delivery> }>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const contactIds = contacts.map(contact => contact.id).join(',');
  const refresh = useCallback(async () => {
    const next = await privateJson(root, overview);
    setData(next);
    setHistory(current => next.inbox.some(item => item.id === current?.id) ? current : undefined);
  }, []);

  useEffect(() => {
    const sync = () => void refresh().catch(() => {
      setData(undefined);
      setHistory(undefined);
      setError('Could not load automatic notices.');
    });
    sync();
    const timer = window.setInterval(() => { if (!document.hidden) sync(); }, 15_000);
    return () => window.clearInterval(timer);
  }, [refresh, contactIds]);

  async function run(action?: () => Promise<unknown>) {
    setBusy(true);
    setError('');
    try { await action?.(); await refresh(); }
    catch (failure) { setError(failure instanceof Error ? failure.message : 'Request failed.'); }
    finally { setBusy(false); }
  }

  function savePreference(event: FormEvent<HTMLFormElement>, id: string) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const receive = fields.get('receive') === 'on';
    void run(() => privateJson(`${root}/preferences/${id}`, z.null(), 'PUT', {
      receive, push: receive && fields.get('push') === 'on',
    }));
  }

  function share(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    void run(async () => {
      await privateJson(`${root}/grants`, grant, 'POST', {
        contactId: fields.get('contactId'), journeyId: fields.get('journeyId'), minutes: Number(fields.get('minutes')),
      });
      form.reset();
    });
  }

  return <section className="feature-card">
    <h2>{t('Automatic trusted contact notices')}</h2>
    <p>{t('Share matching hazard evidence from a monitored journey. Contacts opt in to receive notices. Your route and position stay private.')}</p>
    {error && <p role="alert" className="error">{t(error)}</p>}
    <button type="button" disabled={busy} onClick={() => void run()}>{t('Refresh automatic notices')}</button>
    {data && <>
      <h3>{t('Receiving preferences')}</h3>
      {!contacts.length && <p>{t('Accept a trusted contact to set receiving preferences.')}</p>}
      {contacts.map(contact => {
        const preference = data.preferences.find(item => item.contactId === contact.id);
        return <form key={`${contact.id}/${preference?.receive}/${preference?.push}`} onSubmit={event => savePreference(event, contact.id)}>
          <fieldset disabled={busy}><legend>{contact.username}</legend>
            <label><input type="checkbox" name="receive" defaultChecked={preference?.receive} />{t('Receive matching hazard notices')}</label>
            <label><input type="checkbox" name="push" defaultChecked={preference?.push} />{t('Send private browser reminders when push is enabled')}</label>
            <button>{t('Save receiving preferences')}</button>
          </fieldset>
        </form>;
      })}
      <h3>{t('Sending permissions')}</h3>
      {contacts.length > 0 && !journeys && <button type="button" disabled={busy} onClick={() => void run(async () =>
        setJourneys((await privateJson('journeys', journeyList)).filter(journey => journey.status === 'ACTIVE'))
      )}>{t('Choose a monitored journey')}</button>}
      {journeys?.length === 0 && <p>{t('No active monitored journeys.')}</p>}
      {!!journeys?.length && contacts.length > 0 && <form onSubmit={share}><fieldset disabled={busy}>
        <label>{t('Trusted contact')}<select name="contactId" required defaultValue=""><option value="">{t('Choose a contact')}</option>
          {contacts.map(contact => <option key={contact.id} value={contact.id}>{contact.username}</option>)}</select></label>
        <label>{t('Saved journey')}<select name="journeyId" required defaultValue=""><option value="">{t('Choose a journey')}</option>
          {journeys.map(journey => <option key={journey.id} value={journey.id}>{journey.name}</option>)}</select></label>
        <label>{t('Access for')}<select name="minutes" defaultValue="60"><option value="30">{t('30 minutes')}</option>
          <option value="60">{t('1 hour')}</option><option value="1440">{t('1 day')}</option></select></label>
        <button>{t('Allow automatic notices')}</button>
      </fieldset></form>}
      {!!data.grants.length && <ul>{data.grants.map(item => <li key={item.id}>
        <span>{contacts.find(contact => contact.id === item.contactId)?.username ?? t('Trusted contact')} · {t('Expires')} {dateTime(item.expiresAt)}</span>
        <button type="button" disabled={busy} onClick={() => void run(() => privateJson(`${root}/grants/${item.id}`, z.null(), 'DELETE'))}>{t('Revoke sending permission')}</button>
      </li>)}</ul>}
      <h3>{t('Received notices')}</h3>
      {!data.inbox.length && <p>{t('No automatic notices received.')}</p>}
      {!!data.inbox.length && <ul>{data.inbox.map(item => {
        const sourceUrl = safeSourceUrl(item.sourceUrl ?? '');
        return <li key={item.id}><p><strong>{item.title}</strong> · {item.hazard} · {sourceUrl
          ? <a href={sourceUrl} rel="noopener noreferrer" target="_blank">{item.source}</a> : item.source}
          {' · '}{dateTime(item.createdAt)}</p>
          <div className="feature-actions">
            {item.acknowledgedAt ? <span>{t('Acknowledged')} {dateTime(item.acknowledgedAt)}</span>
              : <button type="button" disabled={busy} onClick={() => void run(() => privateJson(`${root}/inbox/${item.id}/acknowledge`, z.null(), 'POST'))}>{t('Acknowledge notice')}</button>}
            <button type="button" disabled={busy} onClick={() => void run(async () =>
              setHistory({ id: item.id, rows: await privateJson(`${root}/inbox/${item.id}/delivery`, delivery) })
            )}>{t('View push delivery history')}</button>
          </div>
          {history?.id === item.id && (history.rows.length
            ? <ol>{history.rows.map((row, index) => <li key={index}>{dateTime(row.updatedAt)} · {t(states[row.state] ?? row.state)} · {t('Attempts')} {row.attempts}</li>)}</ol>
            : <p>{t('No browser delivery was queued.')}</p>)}
        </li>;
      })}</ul>}
    </>}
  </section>;
}
