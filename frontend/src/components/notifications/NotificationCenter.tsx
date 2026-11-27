"use client";
import { useLocale } from '../../lib/i18n/locale';
import { informationLabel } from '../../lib/maps/hazardLayers';
import { displayLabel, noticeLabel, reportedLabel } from '../../lib/utils/displayLabels';
import { formatTimestamp } from '../../lib/utils/dateUtils';
import { useEffect, useState } from 'react';
import { z } from 'zod';
import { api } from '../../lib/api/journeyApi';
import { noticesSchema } from '../../types/journey';
import { safeSourceUrl } from '../../types/hazard';
import { SessionGate } from '../auth/SessionProvider';
import LoadingState from '../common/LoadingState';
const hazards=['EARTHQUAKE','FLOOD','LANDSLIDE','WILDFIRE','TSUNAMI','CYCLONE','HURRICANE','TYPHOON','TORNADO','VOLCANIC_ERUPTION','SEVERE_WEATHER'] as const;
const levels=['UNKNOWN','INFO','LOW','MODERATE','HIGH','CRITICAL'] as const;
const preferencesSchema=z.object({ enabled:z.boolean(),pushEnabled:z.boolean(),hazardTypes:z.array(z.enum(hazards)),minimumSeverity:z.enum(levels),includeUnknown:z.boolean() });
const itemBase = z.object({ id:z.string().uuid(),readAt:z.string().nullable(),deliveries:z.array(z.object({ channel:z.string(),status:z.string(),attempts:z.number(),lastError:z.string().nullable() })) });
const itemSchema = z.union([
  itemBase.extend({ journeyName:z.string(), notice:noticesSchema.element }),
  itemBase.extend({ locationNotice:z.object({ locationId:z.string().uuid(),locationName:z.string(),createdAt:z.string(),
    change:z.string(),hazardType:z.enum(hazards),severity:z.enum(levels),sourceSeverity:z.string(),source:z.string(),
    title:z.string(),sourceUrl:z.string(),issuedAt:z.string(),expiresAt:z.string() }) }),
]);
const pushSchema=z.object({ configured:z.boolean(),dispatcherEnabled:z.boolean(),publicKey:z.string().nullable() });
type Item=z.infer<typeof itemSchema>;type Preferences=z.infer<typeof preferencesSchema>;
function Inbox() {
  const { t } = useLocale();

  const [items,setItems]=useState<Item[]>([]);const [detail,setDetail]=useState<Item|null>(null);const [page,setPage]=useState(0);
  const [preferences,setPreferences]=useState<Preferences|null>(null);const [push,setPush]=useState<z.infer<typeof pushSchema>|null>(null);
  const [readFilter,setReadFilter]=useState('all');const [hazardFilter,setHazardFilter]=useState('all');const [severityFilter,setSeverityFilter]=useState('all');
  const [busy,setBusy]=useState(true);const [error,setError]=useState('');const [message,setMessage]=useState('');
  useEffect(()=>{ const controller=new AbortController();
    const selected=new URLSearchParams(window.location.search).get('notice');
    Promise.all([api('notifications?includePlaces=true',z.array(itemSchema),'GET',undefined,controller.signal),api('notifications/preferences',preferencesSchema,'GET',undefined,controller.signal),api('notifications/push',pushSchema,'GET',undefined,controller.signal),
      selected && /^[0-9a-f-]{36}$/i.test(selected) ? api(`notifications/${selected}`,itemSchema,'GET',undefined,controller.signal) : Promise.resolve(null)])
      .then(([list,pref,config,item])=>{setItems(list);setPreferences(pref);setPush(config);setDetail(item);}).catch(e=>{if(!controller.signal.aborted)setError(e.message);}).finally(()=>{if(!controller.signal.aborted)setBusy(false);});
    return()=>controller.abort();
  },[]);
  async function run(action:()=>Promise<void>) { setBusy(true);setError('');setMessage('');try{await action();}catch(e){setError(e instanceof Error?e.message:'Notification request failed.');}finally{setBusy(false);} }
  async function load(next:number) { setItems(await api(`notifications?page=${next}&includePlaces=true`,z.array(itemSchema)));setPage(next); }
  async function save(next:Preferences) { setPreferences(await api('notifications/preferences',preferencesSchema,'PATCH',next));setMessage('Notification preferences saved. Changes apply to future notices and pending delivery.'); }
  async function enablePush() {
    if(!push?.publicKey || !preferences) return;
    if(!window.isSecureContext || !('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) throw new Error('Browser notifications require a supported browser and a secure connection.');
    if(await Notification.requestPermission()!=='granted') throw new Error('Browser notification permission was not granted. You can change it in browser settings.');
    const registration=await navigator.serviceWorker.register('/journey-sw.js',{scope:'/',updateViaCache:'none'});await navigator.serviceWorker.ready;
    const old=await registration.pushManager.getSubscription();
    if(old) { await api('notifications/subscriptions/remove',z.null(),'POST',{endpoint:old.endpoint});await old.unsubscribe(); }
    const key=Uint8Array.from(atob(push.publicKey.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
    const subscription=await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:key});
    const exported=subscription.toJSON();
    try { await api('notifications/subscriptions',z.object({id:z.string().uuid()}),'POST',{endpoint:subscription.endpoint,p256dh:exported.keys?.p256dh,auth:exported.keys?.auth}); }
    catch(e) { await subscription.unsubscribe();throw e; }
    await save({...preferences,pushEnabled:true});setMessage('Browser notifications are on for eligible journey and place notices.');
  }
  async function disablePush() {
    const registration='serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration('/') : undefined;
    const subscription=await registration?.pushManager.getSubscription();
    if(subscription) { await api('notifications/subscriptions/remove',z.null(),'POST',{endpoint:subscription.endpoint});await subscription.unsubscribe(); }
    setMessage('Browser notifications turned off on this browser.');
  }
  function card(item: Item) {
    const place = 'locationNotice' in item ? item.locationNotice : null;
    const journey = 'notice' in item ? item : null;
    const event = journey?.notice.evidence.event;
    return <article className="feature-card" key={item.id}>
      <h3>{place?.locationName ?? journey?.journeyName}</h3>
      <p>{t(item.readAt ? 'Read' : 'Unread')} · {place ? 'Saved place · ' + noticeLabel(place.change) : noticeLabel(journey?.notice.type ?? '')} · {formatTimestamp(place?.createdAt ?? journey?.notice.createdAt ?? '')}</p>
      {place && <>
        <p>{displayLabel(place.hazardType)} · {place.source === 'NWS' ? 'National Weather Service' : place.source === 'SACHET' ? 'NDMA SACHET' : place.source}{reportedLabel(place.sourceSeverity) && ' · source severity ' + reportedLabel(place.sourceSeverity)}</p>
        <a href={safeSourceUrl(place.sourceUrl)}>{place.title}</a>
        <p>Issued {formatTimestamp(place.issuedAt)} · Source expiration {formatTimestamp(place.expiresAt)}</p>
        <p>The reported area was within your monitoring radius when checked. Open the official source for current instructions.</p>
      </>}
      {journey && event && <>
        <p>{event.source === 'FIRMS' ? 'Thermal detection' : displayLabel(event.hazardType, 'Earthquake')} · {informationLabel(event.informationType ?? 'OBSERVED_EVENT')} · {event.source}{reportedLabel(event.severity) && ` · source severity: ${reportedLabel(event.severity)}`}</p>
        <a href={safeSourceUrl(event.sourceUrl)}>{event.title}</a><p>{journey.notice.explanation}</p>
        <p>{journey.notice.evidence.distanceKm.toFixed(1)} km from segment {journey.notice.evidence.segmentIndex + 1}</p>
      </>}
      {item.deliveries.map((delivery,index)=><p key={index}>{delivery.channel === 'WEB_PUSH' ? 'Browser push' : displayLabel(delivery.channel)}: {delivery.status === 'SENT' ? 'Accepted by push service' : delivery.status === 'UNCERTAIN' ? 'Delivery unconfirmed' : displayLabel(delivery.status)} ({delivery.attempts} attempts)</p>)}
      <button disabled={busy} onClick={()=>setDetail(item)}>{t("Inspect notice")}</button> {!item.readAt && <button disabled={busy} onClick={()=>void run(async()=>{await api(`notifications/${item.id}/read`,z.null(),'POST');await load(page);if(detail?.id===item.id)setDetail(await api(`notifications/${item.id}`,itemSchema));})}>{t("Mark read")}</button>}
    </article>;
  }
  const filtered=items.filter(item => {
    const event = 'locationNotice' in item ? item.locationNotice : item.notice.evidence.event;
    return (readFilter==='all' || (readFilter==='unread'?!item.readAt:!!item.readAt))
      && (hazardFilter==='all' || event.hazardType===hazardFilter)
      && (severityFilter==='all' || (event.severity??'UNKNOWN')===severityFilter);
  });
  return <><p>See new or updated reports that match your saved journeys or places. Follow local emergency guidance. Push service acceptance does not confirm delivery to your device. When delivery is uncertain, Custerra does not resend automatically.</p>
    {busy && preferences && <p role="status">{t("Updating notifications…")}</p>}{error && <p role="alert">{t(error)}</p>}{message && <p role="status">{t(message)}</p>}
    <details className="inbox-preferences"><summary>{t("Notification preferences & browser delivery")}</summary>{preferences && <form className="feature-card" onSubmit={e=>{e.preventDefault();void run(()=>save(preferences));}}><fieldset disabled={busy}><legend>{t("Notification preferences")}</legend>
      <label><input type="checkbox" checked={preferences.enabled} onChange={e=>setPreferences({...preferences,enabled:e.target.checked})}/>{t("Create notifications for eligible journey and place notices")}</label>
      <label><input type="checkbox" checked={preferences.pushEnabled} onChange={e=>setPreferences({...preferences,pushEnabled:e.target.checked})}/>{t("Allow web push to subscribed browsers")}</label>
      <label>{t("Minimum provider severity")}<select value={preferences.minimumSeverity} onChange={e=>setPreferences({...preferences,minimumSeverity:e.target.value as Preferences['minimumSeverity']})}>{levels.map(level=><option key={level} value={level}>{level === 'UNKNOWN' ? 'Any reported severity' : displayLabel(level)}</option>)}</select></label>
      <label><input type="checkbox" checked={preferences.includeUnknown} onChange={e=>setPreferences({...preferences,includeUnknown:e.target.checked})}/>{t("Include reports without a source severity")}</label>
      <p>The reporting source sets severity. USGS earthquakes and satellite heat detections often come without a severity rating.</p>
      <fieldset><legend>Hazard families</legend>{hazards.map(hazard=><label key={hazard}><input type="checkbox" checked={preferences.hazardTypes.includes(hazard)} onChange={e=>setPreferences({...preferences,hazardTypes:e.target.checked?[...preferences.hazardTypes,hazard]:preferences.hazardTypes.filter(h=>h!==hazard)})}/>{hazard==='WILDFIRE'?'Wildfire and thermal detections' : displayLabel(hazard)}</label>)}</fieldset>
      <button>{t("Save preferences")}</button></fieldset></form>}
    <section className="feature-card"><h2>{t("Browser delivery")}</h2><p>{push?.configured && push.dispatcherEnabled ? 'Browser notifications are available.' : 'Web push is unavailable here. Eligible notices still appear in your inbox.'}</p>
      <p>Journey notices may show journey names and source event details on your lock screen. Place alerts use a generic preview. Signing out revokes subscriptions registered in that session. Messages already accepted by a push service may still arrive.</p>
      <button disabled={busy||!push?.configured||!push.dispatcherEnabled} onClick={()=>void run(enablePush)}>{t("Enable this browser")}</button> <button disabled={busy} onClick={()=>void run(disablePush)}>{t("Disable this browser")}</button></section>
    </details>{detail && <section aria-label="Selected notification"><h2>Selected notification</h2>{card(detail)}</section>}
    <section aria-label={t("Notification inbox")}><h2>{t("Recent notifications")}</h2><div className="inbox-filters"><label>{t("Read state")}<select value={readFilter} onChange={e=>setReadFilter(e.target.value)}><option value="all">{t("All notices")}</option><option value="unread">{t("Unread")}</option><option value="read">{t("Read")}</option></select></label><label>{t("Hazard family")}<select value={hazardFilter} onChange={e=>setHazardFilter(e.target.value)}><option value="all">{t("All hazards")}</option>{hazards.map(h=><option key={h} value={h}>{displayLabel(h)}</option>)}</select></label><label>Provider severity filter<select value={severityFilter} onChange={e=>setSeverityFilter(e.target.value)}><option value="all">{t("All severities")}</option>{levels.map(l=><option key={l} value={l}>{l === 'UNKNOWN' ? 'No source severity' : displayLabel(l)}</option>)}</select></label></div><p className="timestamp">Filters apply to the current page of retrieved notices.</p><div className="notification-grid">{filtered.map(card)}</div>{items.length>0 && !filtered.length && <p className="empty">{t("No notices match these filters on the current page.")}</p>}{busy && !preferences && <LoadingState message="Loading notifications…"/>}{!busy && !error && !items.length && <p>No notifications on this page. This does not establish safe travel conditions.</p>}
      <button disabled={busy||page===0} onClick={()=>void run(()=>load(page-1))}>{t("Previous notifications")}</button> <button disabled={busy||items.length<50} onClick={()=>void run(()=>load(page+1))}>{t("Next notifications")}</button> <button disabled={busy} onClick={()=>void run(()=>load(page))}>{t("Reload notifications")}</button></section></>;
}
export default function NotificationCenter() {
  const { t } = useLocale();
 return <div className="app-shell"><main className="feature-page"><div className="page-heading"><h1>{t("Journey notifications")}</h1></div><SessionGate><Inbox/></SessionGate></main></div>; }
