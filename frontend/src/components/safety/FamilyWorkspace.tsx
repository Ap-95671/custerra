'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { z } from 'zod';
import { privateJson } from '../../lib/api/privateApi';
import { useLocale } from '../../lib/i18n/locale';
import { safeSourceUrl } from '../../types/hazard';
import { pointSchema, storedRouteSchema } from '../../types/journey';
import { SessionGate } from '../auth/SessionProvider';
import { AutomaticFamilyNotices } from './AutomaticFamilyNotices';

const uuid = z.string().uuid();
const kind = z.enum(['LOCATION', 'JOURNEY', 'CHECK_IN', 'ALERT']);
const labels = { LOCATION: 'Location', JOURNEY: 'Journey', CHECK_IN: 'Check-in', ALERT: 'Hazard alert' };
const statuses: Record<string, string> = { PENDING: 'Awaiting response', ACCEPTED: 'Accepted', REJECTED: 'Declined', REVOKED: 'Access removed', EXPIRED: 'Expired' };
const actions: Record<string, string> = {
  INVITED: 'Sent an invitation', ACCEPTED: 'Accepted invitation', REJECTED: 'Declined invitation',
  REVOKED: 'Removed access', SHARED: 'Started sharing', OPENED: 'Opened shared information',
  ACKNOWLEDGED: 'Acknowledged a check-in', STOPPED: 'Stopped sharing', HISTORY_CLEARED: 'Cleared location history',
};
const contactsSchema = z.array(z.object({
  id: uuid, username: z.string(), incoming: z.boolean(), status: z.string(), expiresAt: z.string(),
}));
const shareSchema = z.object({
  id: uuid, contactId: uuid, sent: z.boolean(), kind, createdAt: z.string(), expiresAt: z.string(), acknowledgedAt: z.string().nullable(),
});
const activitySchema = z.array(z.object({ action: z.string(), yours: z.boolean(), kind: kind.nullable(), time: z.string(), expiresAt: z.string().nullable() }));
const contentSchema = z.object({ grant: shareSchema, data: z.unknown() });
const journeysSchema = z.array(z.object({ id: uuid, name: z.string() }));
const alertsSchema = z.array(z.object({
  id: uuid,
  locationNotice: z.object({ title: z.string() }).nullish(),
  notice: z.object({ evidence: z.object({ event: z.object({ title: z.string() }) }) }).nullish(),
}));
const created = z.object({ id: uuid });
type Kind = z.infer<typeof kind>;

function SharedContent({ item }: { item: z.infer<typeof contentSchema> }) {
  const { dateTime } = useLocale();
  switch (item.grant.kind) {
    case 'LOCATION': {
      const point = pointSchema.parse(item.data);
      return <p>Shared position {point.latitude.toFixed(5)}°, {point.longitude.toFixed(5)}°</p>;
    }
    case 'JOURNEY': {
      const journey = z.object({ name: z.string(), route: storedRouteSchema }).parse(item.data);
      const first = journey.route.points[0];
      const last = journey.route.points.at(-1)!;
      return <div><strong>{journey.name}</strong><p>Start {first.latitude.toFixed(4)}°, {first.longitude.toFixed(4)}° · Destination {last.latitude.toFixed(4)}°, {last.longitude.toFixed(4)}°</p>
        <details><summary>Route coordinates</summary><ol>{journey.route.points.filter((_, index, points) => index % Math.ceil(points.length / 50) === 0 || index === points.length - 1).map((point, index) => <li key={index}>{point.latitude.toFixed(4)}°, {point.longitude.toFixed(4)}°</li>)}</ol></details></div>;
    }
    case 'CHECK_IN':
      return <p>{item.data === 'OK' ? 'I’m okay.' : 'Please contact me.'}</p>;
    case 'ALERT': {
      const alert = z.object({ title: z.string(), source: z.string(), sourceUrl: z.string().nullable(), issuedAt: z.string().nullable() }).parse(item.data);
      return <p><a href={safeSourceUrl(alert.sourceUrl ?? '')}>{alert.title}</a> · {alert.source}{alert.issuedAt && <> · {dateTime(alert.issuedAt)}</>}</p>;
    }
  }
}

function FamilyPanel() {
  const { dateTime } = useLocale();
  const [contacts, setContacts] = useState<z.infer<typeof contactsSchema>>([]);
  const [shares, setShares] = useState<z.infer<typeof shareSchema>[]>([]);
  const [contactId, setContactId] = useState('');
  const [sharingKind, setSharingKind] = useState<Kind>('CHECK_IN');
  const [content, setContent] = useState<z.infer<typeof contentSchema>>();
  const [activity, setActivity] = useState<z.infer<typeof activitySchema>>();
  const [journeys, setJourneys] = useState<z.infer<typeof journeysSchema>>([]);
  const [alerts, setAlerts] = useState<z.infer<typeof alertsSchema>>([]);
  const [position, setPosition] = useState<{ latitude: number; longitude: number }>();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const refresh = useCallback(async () => {
    const [nextContacts, nextShares] = await Promise.all([
      privateJson('family/contacts', contactsSchema),
      privateJson('family/shares', z.array(shareSchema)),
    ]);
    setContacts(nextContacts);
    setShares(nextShares);
    setContent(previous => nextShares.some(share => share.id === previous?.grant.id) ? previous : undefined);
  }, []);

  useEffect(() => {
    const sync = () => void refresh().catch(failure => {
      setContent(undefined);
      setError(failure instanceof Error ? failure.message : 'Could not load trusted contacts.');
    });
    sync();
    const timer = window.setInterval(() => { if (!document.hidden) sync(); }, 30_000);
    return () => window.clearInterval(timer);
  }, [refresh]);

  useEffect(() => {
    if (!content) return;
    const timer = window.setTimeout(() => setContent(undefined), Math.max(0, new Date(content.grant.expiresAt).getTime() - Date.now()));
    return () => window.clearTimeout(timer);
  }, [content]);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError('');
    setMessage('');
    try { await action(); }
    catch (failure) { setError(failure instanceof Error ? failure.message : 'The request failed.'); }
    finally { setBusy(false); }
  }

  function invite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const username = new FormData(form).get('username');
    void run(async () => {
      await privateJson('family/contacts', created, 'POST', { username });
      form.reset();
      await refresh();
      setMessage('Invitation sent.');
    });
  }

  function decide(id: string, decision: 'ACCEPT' | 'REJECT' | 'REVOKE') {
    void run(async () => {
      await privateJson(`family/contacts/${id}`, z.null(), 'PATCH', { decision });
      if (decision === 'REVOKE') setContent(undefined);
      await refresh();
      setMessage(decision === 'ACCEPT' ? 'Contact accepted.' : decision === 'REJECT' ? 'Invitation declined.' : 'Contact access removed.');
    });
  }

  function changeKind(next: Kind) {
    setSharingKind(next);
    setPosition(undefined);
    if (next === 'JOURNEY') void run(async () => setJourneys(await privateJson('journeys', journeysSchema)));
    if (next === 'ALERT') void run(async () => setAlerts(await privateJson('notifications?includePlaces=true', alertsSchema)));
  }

  function share(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    const payload = { contactId, kind: sharingKind, minutes: Number(fields.get('minutes')) };
    void run(async () => {
      const data = sharingKind === 'LOCATION' ? { latitude: Number(fields.get('latitude')), longitude: Number(fields.get('longitude')) }
        : sharingKind === 'CHECK_IN' ? { checkIn: fields.get('checkIn') }
        : sharingKind === 'JOURNEY' ? { journeyId: fields.get('journeyId') }
        : { notificationId: fields.get('notificationId') };
      await privateJson('family/shares', created, 'POST', { ...payload, ...data });
      setPosition(undefined);
      form.reset();
      await refresh();
      setMessage('Shared with your contact.');
    });
  }

  const accepted = contacts.filter(contact => contact.status === 'ACCEPTED');
  const incoming = contacts.filter(contact => contact.incoming && contact.status === 'PENDING').length;
  const received = shares.filter(item => !item.sent).length;
  return <>
    <p>Invitations and updates appear here for both contacts. Choose exactly what to share and when access ends.</p>
    <div className="feature-actions"><button disabled={busy} onClick={() => void run(refresh)}>Refresh contact updates</button>
      <span role="status">{incoming} pending {incoming === 1 ? 'invitation' : 'invitations'} · {received} shared with you</span></div>
    {error && <p role="alert" className="error">{error}</p>}
    {message && <p role="status" className="notice">{message}</p>}
    <div className="settings-grid">
      <section className="feature-card"><h2>Contact invitations</h2>
        <form onSubmit={invite}><label>Contact’s username<input name="username" required minLength={3} maxLength={40} pattern="[A-Za-z0-9_]+" autoComplete="off" /></label><button disabled={busy}>Send invitation</button></form>
        {!contacts.length && <p>No trusted contacts yet.</p>}
        <ul>{contacts.map(contact => <li key={contact.id}><p><strong>{contact.username}</strong> · {statuses[contact.status] ?? contact.status}</p>
          {contact.status === 'PENDING' && <p>Invitation expires {dateTime(contact.expiresAt)}</p>}
          <div className="feature-actions">{contact.status === 'PENDING' && contact.incoming && <>
            <button disabled={busy} onClick={() => decide(contact.id, 'ACCEPT')}>Accept</button>
            <button disabled={busy} onClick={() => decide(contact.id, 'REJECT')}>Decline</button>
          </>}{(contact.status === 'ACCEPTED' || (contact.status === 'PENDING' && !contact.incoming)) &&
            <button disabled={busy} onClick={() => decide(contact.id, 'REVOKE')}>{contact.status === 'ACCEPTED' ? 'Remove access' : 'Cancel invitation'}</button>}
            <button disabled={busy} onClick={() => void run(async () => setActivity(await privateJson(`family/contacts/${contact.id}/history`, activitySchema)))}>View history</button></div>
        </li>)}</ul>
      </section>
      <section className="feature-card"><h2>Share with a trusted contact</h2>
        {!accepted.length ? <p>Sharing is available after a contact accepts.</p> :
        <form onSubmit={share}><fieldset disabled={busy}>
          <label>Trusted contact<select required value={contactId} onChange={event => setContactId(event.target.value)}><option value="">Choose a contact</option>{accepted.map(contact => <option key={contact.id} value={contact.id}>{contact.username}</option>)}</select></label>
          <label>Share<select value={sharingKind} onChange={event => changeKind(kind.parse(event.target.value))}>{kind.options.map(option => <option value={option} key={option}>{labels[option]}</option>)}</select></label>
          <label>Access for<select key={sharingKind} name="minutes" defaultValue="30"><option value="15">15 minutes</option><option value="30">30 minutes</option><option value="60">1 hour</option>{sharingKind !== 'LOCATION' && <option value="1440">1 day</option>}</select></label>
          {sharingKind === 'LOCATION' && <>
            <p>Share one position for up to one hour. Sending a new position replaces the previous one.</p>
            <label>Latitude<input required name="latitude" type="number" step="any" min={-90} max={90} key={`lat${position?.latitude}`} defaultValue={position?.latitude} /></label>
            <label>Longitude<input required name="longitude" type="number" step="any" min={-180} max={180} key={`lon${position?.longitude}`} defaultValue={position?.longitude} /></label>
            <button type="button" onClick={() => navigator.geolocation?.getCurrentPosition(value => setPosition({ latitude: value.coords.latitude, longitude: value.coords.longitude }), () => setError('Could not read your position.'), { timeout: 8000 })}>Fill current position</button>
          </>}
          {sharingKind === 'CHECK_IN' && <label>Check-in message<select name="checkIn"><option value="OK">I’m okay</option><option value="PLEASE_CONTACT_ME">Please contact me</option></select></label>}
          {sharingKind === 'JOURNEY' && <label>Saved journey<select name="journeyId" required defaultValue=""><option value="">{journeys.length ? 'Choose a journey' : 'No saved journeys'}</option>{journeys.map(journey => <option key={journey.id} value={journey.id}>{journey.name}</option>)}</select></label>}
          {sharingKind === 'ALERT' && <label>Recent hazard alert<select name="notificationId" required defaultValue=""><option value="">{alerts.length ? 'Choose an alert' : 'No recent alerts'}</option>{alerts.map(alert => <option key={alert.id} value={alert.id}>{alert.locationNotice?.title ?? alert.notice?.evidence.event.title}</option>)}</select></label>}
          <button>Confirm sharing</button>
        </fieldset></form>}
      </section>
    </div>
    <section className="feature-card"><h2>Active sharing</h2>
      {!shares.length && <p>There are no active shares.</p>}
      <ul>{shares.map(item => <li key={item.id}><p>{labels[item.kind]} · {item.sent ? 'Sent to' : 'From'} {contacts.find(contact => contact.id === item.contactId)?.username ?? 'trusted contact'} · Expires {dateTime(item.expiresAt)}{item.acknowledgedAt && <> · Acknowledged {dateTime(item.acknowledgedAt)}</>}</p>
        <div className="feature-actions"><button disabled={busy} onClick={() => void run(async () => {
          setContent(undefined);
          setContent(await privateJson(`family/shares/${item.id}/open`, contentSchema, 'POST'));
        })}>Open {labels[item.kind].toLowerCase()}</button>
        {item.sent && <button disabled={busy} onClick={() => void run(async () => {
          await privateJson(`family/shares/${item.id}`, z.null(), 'DELETE');
          await refresh();
          setMessage('Sharing stopped.');
        })}>Stop sharing</button>}
        {!item.sent && item.kind === 'CHECK_IN' && !item.acknowledgedAt && <button disabled={busy} onClick={() => void run(async () => {
          await privateJson(`family/shares/${item.id}/acknowledge`, z.null(), 'POST');
          await refresh();
          setMessage('Check-in acknowledged.');
        })}>Acknowledge</button>}</div>
      </li>)}</ul>
      {content && <section aria-label="Shared information"><h3>{labels[content.grant.kind]}</h3><SharedContent item={content} /><button onClick={() => setContent(undefined)}>Close details</button></section>}
    </section>
    <AutomaticFamilyNotices contacts={accepted} />
    {activity && <section className="feature-card"><h2>Consent and access history</h2>
      {activity.length ? <ol>{activity.map((item, index) => <li key={index}>{dateTime(item.time)} · {item.yours ? 'You' : 'Contact'} · {actions[item.action]}{item.kind && <> · {labels[item.kind]}</>}</li>)}</ol> : <p>No recent activity.</p>}
      <button onClick={() => setActivity(undefined)}>Close history</button>
    </section>}
  </>;
}

export default function FamilyWorkspace() {
  const { t } = useLocale();
  return <main className="feature-page"><div className="page-heading"><h1>{t('Trusted contacts')}</h1></div><SessionGate><FamilyPanel /></SessionGate></main>;
}
