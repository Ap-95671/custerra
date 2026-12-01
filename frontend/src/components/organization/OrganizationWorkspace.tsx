'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { z } from 'zod';
import { privateJson } from '../../lib/api/privateApi';
import { useLocale } from '../../lib/i18n/locale';
import { safeSourceUrl } from '../../types/hazard';
import { intelligenceSchema, type Intelligence } from '../../types/intelligence';
import { SessionGate } from '../auth/SessionProvider';
import { OrganizationDeveloperAccess } from '../developer/DeveloperWorkspace';
import OrganizationWebhooks from '../developer/OrganizationWebhooks';
import { OrganizationReports } from './OrganizationReports';
import { OrganizationTravel, OrganizationEntitlements } from './OrganizationTravel';
const uuid = z.string().uuid();
const role = z.enum(['OWNER','ADMIN','ANALYST','VIEWER']);
const roleNames = { OWNER: 'Owner', ADMIN: 'Administrator', ANALYST: 'Analyst', VIEWER: 'Viewer' };
const org = z.object({ id: uuid, name: z.string(), role });
const member = z.object({ id: uuid, username: z.string(), role, self: z.boolean() });
const invitation = z.object({ id: uuid, organization: z.string(), username: z.string(), role, expiresAt: z.string() });
const asset = z.object({ id: uuid, name: z.string(), latitude: z.number(), longitude: z.number(), radiusKm: z.number(), createdAt: z.string() });
const overview = z.object({ organization: org, members: z.array(member), assets: z.array(asset), invitations: z.array(invitation) });
const audit = z.array(z.object({ action: z.string(), actor: z.string(), occurredAt: z.string() }));
const auditNames: Record<string, string> = {
  CREATED: 'Created workspace', RENAMED: 'Renamed workspace', INVITED: 'Invited member', ACCEPTED: 'Accepted invitation',
  DECLINED: 'Declined invitation', CANCELLED: 'Cancelled invitation', MEMBER_REMOVED: 'Removed member',
  ROLE_CHANGED: 'Changed a role', LEFT: 'Left workspace', OWNERSHIP_TRANSFERRED: 'Transferred ownership',
  ASSET_CREATED: 'Added asset', ASSET_UPDATED: 'Edited asset', ASSET_REMOVED: 'Removed asset',
  API_KEY_CREATED: 'Created API key', API_KEY_REVOKED: 'Revoked API key', API_KEY_ROTATED: 'Rotated API key',
};
type Asset = z.infer<typeof asset>;
type Overview = z.infer<typeof overview>;

function download(data: unknown) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'custerra-organization-assets.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

function Workspace() {
  const { dateTime } = useLocale();
  const [organizations, setOrganizations] = useState<z.infer<typeof org>[]>([]);
  const [incoming, setIncoming] = useState<z.infer<typeof invitation>[]>([]);
  const [current, setCurrent] = useState<Overview>();
  const [editing, setEditing] = useState<Asset | null>();
  const [pendingRemoval, setPendingRemoval] = useState<string>();
  const [evidence, setEvidence] = useState<{ name: string; result: Intelligence }>();
  const [activity, setActivity] = useState<z.infer<typeof audit>>();
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');

  useEffect(() => {
    let active = true;
    Promise.all([privateJson('organizations', z.array(org)), privateJson('organizations/invitations', z.array(invitation))])
      .then(([list, invites]) => { if (active) { setOrganizations(list); setIncoming(invites); } })
      .catch(failure => { if (active) setError(failure.message); })
      .finally(() => { if (active) setBusy(false); });
    return () => { active = false; };
  }, []);

  async function refresh() {
    const [list, invites] = await Promise.all([privateJson('organizations', z.array(org)), privateJson('organizations/invitations', z.array(invitation))]);
    setOrganizations(list);
    setIncoming(invites);
  }

  function run(task: () => Promise<void>, message?: string) {
    setBusy(true);
    setError('');
    setStatus('');
    void task().then(() => { if (message) setStatus(message); })
      .catch(failure => setError(failure instanceof Error ? failure.message : 'Organization request failed.'))
      .finally(() => setBusy(false));
  }

  function select(id: string) {
    setCurrent(undefined);
    setEvidence(undefined);
    setActivity(undefined);
    setEditing(undefined);
    setPendingRemoval(undefined);
    if (id) run(async () => setCurrent(await privateJson(`organizations/${id}`, overview)));
  }

  function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const name = new FormData(form).get('name');
    run(async () => {
      const created = await privateJson('organizations', org, 'POST', { name });
      form.reset();
      await refresh();
      setEvidence(undefined);
      setActivity(undefined);
      setEditing(undefined);
      setCurrent(await privateJson(`organizations/${created.id}`, overview));
    }, 'Organization created.');
  }

  const chosen = current?.organization;
  const base = chosen ? `organizations/${chosen.id}` : '';
  const admin = chosen?.role === 'OWNER' || chosen?.role === 'ADMIN';
  const editor = admin || chosen?.role === 'ANALYST';
  const assignable = chosen?.role === 'OWNER' ? ['ADMIN', 'ANALYST', 'VIEWER'] as const : ['ANALYST', 'VIEWER'] as const;

  async function update(path: string, method: string, body?: unknown) {
    await privateJson(`${base}${path}`, z.null(), method, body);
    setCurrent(await privateJson(base, overview));
    setActivity(undefined);
  }

  return <>
    <p>Manage an organization’s members and review hazard evidence for sites your team is authorized to monitor.</p>
    <div className="settings-grid">
      <section className="feature-card"><h2>Workspaces</h2>
        <label>Organization<select value={chosen?.id ?? ''} disabled={busy} onChange={event => select(event.target.value)}>
          <option value="">Choose a workspace</option>{organizations.map(item => <option value={item.id} key={item.id}>{item.name} · {roleNames[item.role]}</option>)}
        </select></label>
        <form onSubmit={create}><fieldset disabled={busy}><label>New organization name<input name="name" required minLength={3} maxLength={100} /></label><button>Create organization</button></fieldset></form>
      </section>
      <section className="feature-card"><h2>Invitations</h2>
        {!incoming.length && <p>No pending organization invitations.</p>}
        <ul>{incoming.map(invite => <li key={invite.id}><p>{invite.organization} · {roleNames[invite.role]} · expires {dateTime(invite.expiresAt)}</p>
          <div className="feature-actions">{(['ACCEPT', 'DECLINE'] as const).map(decision =>
            <button key={decision} disabled={busy} onClick={() => run(async () => {
              await privateJson(`organizations/invitations/${invite.id}`, z.null(), 'PATCH', { decision });
              await refresh();
            }, decision === 'ACCEPT' ? 'Invitation accepted.' : 'Invitation declined.')}>{decision === 'ACCEPT' ? 'Join organization' : 'Decline invitation'}</button>)}</div>
        </li>)}</ul>
      </section>
    </div>
    {busy && <p role="status">Updating workspace…</p>}
    {status && <p role="status" className="notice">{status}</p>}
    {error && <p role="alert" className="error">{error}</p>}
    {current && chosen && <>
      <section className="feature-card"><h2>{chosen.name}</h2><p>Your role · {roleNames[chosen.role]}</p>
        {admin && <div className="feature-actions">
          <button disabled={busy} onClick={() => run(async () => setActivity(await privateJson(`${base}/audit`, audit)))}>View audit history</button>
          <button disabled={busy} onClick={() => run(async () => download(await privateJson(`${base}/export`, z.object({
            version: z.number(), organization: z.string(), exportedAt: z.string(), assets: z.array(asset),
          }))))}>Download asset inventory</button>
        </div>}
        {activity && <><h3>Recent workspace activity</h3><ul>{activity.map((item, index) => <li key={index}>{dateTime(item.occurredAt)} · {item.actor} · {auditNames[item.action] ?? 'Workspace change'}</li>)}</ul>
          <button onClick={() => setActivity(undefined)}>Close audit history</button></>}
      </section>
      {admin && <OrganizationDeveloperAccess key={chosen.id} tenant={chosen.id} />}
      {admin && <OrganizationWebhooks key={`webhooks:${chosen.id}`} tenant={chosen.id} />}
      {admin && <OrganizationReports key={`reports:${chosen.id}`} tenant={chosen.id} />}
      <OrganizationTravel key={`travel:${chosen.id}`} tenant={chosen.id} canManage={admin} />
      {admin && <OrganizationEntitlements key={`billing:${chosen.id}`} tenant={chosen.id} />}
      <section className="feature-card"><h2>Asset inventory</h2>
        <p>Evidence checks use the most recent seven days of available source records and disclose source coverage.</p>
        {editor && <button disabled={busy} onClick={() => setEditing(null)}>Add an authorized site</button>}
        {editing !== undefined && <form key={editing?.id ?? 'create'} onSubmit={event => {
          event.preventDefault();
          const fields = new FormData(event.currentTarget);
          run(async () => {
            await privateJson(`${base}/assets${editing ? '/' + editing.id : ''}`, asset, editing ? 'PUT' : 'POST', {
              name: fields.get('name'), latitude: Number(fields.get('latitude')), longitude: Number(fields.get('longitude')), radiusKm: Number(fields.get('radius')),
            });
            setCurrent(await privateJson(base, overview));
            setEditing(undefined);
            setEvidence(undefined);
          }, 'Asset saved.');
        }}>
          <fieldset disabled={busy}><legend>{editing ? 'Edit asset' : 'New asset'}</legend>
            <label>Asset name<input name="name" required maxLength={100} defaultValue={editing?.name} /></label>
            <div className="field-pair"><label>Latitude<input name="latitude" required type="number" step="any" min={-90} max={90} defaultValue={editing?.latitude} /></label>
              <label>Longitude<input name="longitude" required type="number" step="any" min={-180} max={180} defaultValue={editing?.longitude} /></label></div>
            <label>Monitoring radius (km)<input name="radius" type="number" required min={1} max={1000} step="any" defaultValue={editing?.radiusKm ?? 25} /></label>
            <button>Save asset</button> <button type="button" onClick={() => setEditing(undefined)}>Cancel</button>
          </fieldset>
        </form>}
        {!current.assets.length && <p>No assets are registered.</p>}
        <ul>{current.assets.map(item => <li key={item.id}><p><strong>{item.name}</strong> · {item.radiusKm} km</p>
          <div className="feature-actions"><button disabled={busy} onClick={() => run(async () => {
            setEvidence(undefined);
            setEvidence({ name: item.name, result: await privateJson(`${base}/assets/${item.id}/evidence`, intelligenceSchema) });
          })}>Check hazard evidence</button>
            {editor && <><button disabled={busy} onClick={() => setEditing(item)}>Edit asset</button><button disabled={busy} onClick={() => setPendingRemoval(item.id)}>Remove asset</button></>}
          </div>
          {pendingRemoval === item.id && <div className="feature-actions"><button disabled={busy} onClick={() => run(async () => {
            await update(`/assets/${item.id}`, 'DELETE');
            setPendingRemoval(undefined);
            setEvidence(undefined);
          }, 'Asset removed.')}>Confirm removal</button><button onClick={() => setPendingRemoval(undefined)}>Cancel</button></div>}
        </li>)}</ul>
        {evidence && <div><h3>{evidence.name}</h3><p>Retrieved {dateTime(evidence.result.retrievedAt)}</p>
          <ul>{evidence.result.sources.map(source => <li key={source.source}>{source.source} · {source.coverageStatus.toLowerCase()} {source.limitations.join(' ')}</li>)}</ul>
          {evidence.result.items.length ? <ul>{evidence.result.items.slice(0,50).map(({ event }) => <li key={event.source + event.id}><a href={safeSourceUrl(event.sourceUrl)}>{event.title}</a> · {event.source}</li>)}</ul>
            : <p>No matching source records in this check. Coverage may be incomplete.</p>}
          <button onClick={() => setEvidence(undefined)}>Close evidence</button></div>}
      </section>
      <section className="feature-card"><h2>Membership</h2>
        <ul>{current.members.map(person => <li key={person.id}>
          <p>{person.username} · {roleNames[person.role]}</p>
          {admin && !person.self && person.role !== 'OWNER' && (person.role !== 'ADMIN' || chosen.role === 'OWNER') &&
            <form onSubmit={event => {
              event.preventDefault();
              const next = new FormData(event.currentTarget).get('role');
              run(() => update(`/members/${person.id}`, 'PATCH', { role: next }), 'Role updated.');
            }}>
              <fieldset disabled={busy}><label>Role for {person.username}<select name="role" defaultValue={person.role}>{assignable.map(option => <option key={option} value={option}>{roleNames[option]}</option>)}</select></label>
                <button>Set role</button> <button type="button" onClick={() => run(() => update(`/members/${person.id}`, 'DELETE'), 'Member removed.')}>Remove member</button></fieldset>
            </form>}
        </li>)}</ul>
        {admin && <>
          <form onSubmit={event => {
            event.preventDefault();
            const form = event.currentTarget;
            const fields = new FormData(form);
            run(async () => {
              await update('/invitations', 'POST', { username: fields.get('username'), role: fields.get('role') });
              form.reset();
            }, 'Invitation sent.');
          }}><fieldset disabled={busy}><legend>Invite a member</legend>
            <label>Username<input name="username" required pattern="[A-Za-z0-9_]{3,40}" /></label>
            <label>Role<select name="role" defaultValue="VIEWER">{assignable.map(option => <option value={option} key={option}>{roleNames[option]}</option>)}</select></label>
            <button>Send invitation</button>
          </fieldset></form>
          {current.invitations.length > 0 && <ul>{current.invitations.map(item => <li key={item.id}>{item.username} · {roleNames[item.role]} · expires {dateTime(item.expiresAt)}
            {(chosen.role === 'OWNER' || item.role !== 'ADMIN') && <button disabled={busy} onClick={() => run(() => update(`/invitations/${item.id}`, 'DELETE'), 'Invitation cancelled.')}>Cancel invitation</button>}</li>)}</ul>}
          <details><summary>Rename workspace</summary><form onSubmit={event => {
            event.preventDefault(); const name = new FormData(event.currentTarget).get('name');
            run(async () => { await update('', 'PATCH', { name }); await refresh(); }, 'Workspace renamed.');
          }}><label>Workspace name<input name="name" required minLength={3} maxLength={100} defaultValue={chosen.name} /></label><button disabled={busy}>Save name</button></form></details>
        </>}
        {chosen.role === 'OWNER' ? <details><summary>Ownership and deletion</summary>
          {current.members.length > 1 && <form onSubmit={event => {
            event.preventDefault();
            const memberId = new FormData(event.currentTarget).get('memberId');
            run(async () => { await update('/transfer', 'POST', { memberId }); await refresh(); }, 'Ownership transferred.');
          }}><label>Transfer ownership to<select name="memberId" required defaultValue="">
            <option value="">Choose a member</option>{current.members.filter(person => !person.self).map(person => <option key={person.id} value={person.id}>{person.username}</option>)}
          </select></label><button disabled={busy}>Confirm ownership transfer</button></form>}
          <form onSubmit={event => {
            event.preventDefault();
            const name = new FormData(event.currentTarget).get('name');
            run(async () => {
              await privateJson(`${base}/delete`, z.null(), 'POST', { name });
              setCurrent(undefined);
              await refresh();
            }, 'Organization deleted.');
          }}><label>Type {chosen.name} to delete this organization and its assets<input name="name" required maxLength={100} autoComplete="off" /></label>
            <button disabled={busy}>Permanently delete organization</button></form>
        </details> : <button disabled={busy} onClick={() => run(async () => {
          await privateJson(`${base}/leave`, z.null(), 'POST'); setCurrent(undefined); await refresh();
        }, 'You left the organization.')}>Leave organization</button>}
      </section>
    </>}
  </>;
}

export default function OrganizationWorkspace() {
  const { t } = useLocale();
  return <main className="feature-page"><div className="page-heading"><h1>{t('Organizations')}</h1></div><SessionGate><Workspace /></SessionGate></main>;
}
