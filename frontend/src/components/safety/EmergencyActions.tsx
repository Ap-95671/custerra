'use client';
import { useLocale } from '../../lib/i18n/locale';

import { useState } from 'react';
import { prepareOfflineReader } from '../../offline/cacheManager';
import NearbyFacilities from './NearbyFacilities';

export default function EmergencyActions() {
  const { t } = useLocale();

  const [position, setPosition] = useState<GeolocationCoordinates | null>(null);
  const location = position ? position.latitude.toFixed(5) + ', ' + position.longitude.toFixed(5)
    + ' (device accuracy about ' + Math.ceil(position.accuracy) + ' m)' : '';
  const [locating, setLocating] = useState(false);
  const [locationStatus, setLocationStatus] = useState('');
  const [includeLocation, setIncludeLocation] = useState(false);
  const [checkInStatus, setCheckInStatus] = useState('');
  const [offlineStatus, setOfflineStatus] = useState('');
  const [saving, setSaving] = useState(false);

  function locate() {
    if (!navigator.geolocation) {
      setLocationStatus('This browser cannot provide your location.');
      return;
    }
    setLocating(true);
    setPosition(null);
    setIncludeLocation(false);
    setLocationStatus('Requesting your device location…');
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      setPosition(coords);
      setLocationStatus('');
      setLocating(false);
    }, error => {
      setLocationStatus(error.code === error.PERMISSION_DENIED ? 'Location permission was denied.' : 'Your device could not get a position.');
      setLocating(false);
    }, { timeout: 10000, maximumAge: 0 });
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(location);
      setLocationStatus('Copied. You can paste it into a message to someone you trust.');
    } catch {
      setLocationStatus('Select and copy the displayed coordinates manually.');
    }
  }

  async function saveOffline() {
    setSaving(true);
    setOfflineStatus('Saving emergency reference…');
    try {
      await prepareOfflineReader();
      setOfflineStatus('Emergency numbers and guidance are available offline in this browser.');
    } catch {
      setOfflineStatus('Could not save the emergency reference. Stay online and try again.');
    } finally { setSaving(false); }
  }

  async function shareCheckIn() {
    const text = 'I’m checking in. Please let me know you received this.' + (includeLocation && location ? ' My device location is ' + location + '.' : '');
    try {
      if (navigator.share) {
        await navigator.share({ text });
        setCheckInStatus('Confirm delivery with the recipient.');
      } else {
        await navigator.clipboard.writeText(text);
        setCheckInStatus('Copied. Open a messaging app, choose your contact and send the check-in.');
      }
    } catch (error) {
      setCheckInStatus(error instanceof DOMException && error.name === 'AbortError'
        ? 'Check-in cancelled.' : 'Could not open sharing. Contact your recipient directly.');
    }
  }

  return <>
    <section className="feature-card" aria-labelledby="emergency-location">
      <h2 id="emergency-location">{t("Your location")}</h2>
      <p>Display coordinates to read to a dispatcher or copy to a message. Showing coordinates keeps them on this screen. Facility searches and sharing are separate actions.</p>
      <div className="emergency-actions">
        <button type="button" onClick={locate} disabled={locating}>{t("Show my location")}</button>
        {location && <><button type="button" onClick={copy}>{t("Copy location")}</button><button type="button" onClick={() => { setPosition(null); setIncludeLocation(false); setLocationStatus('Location cleared.'); }}>{t("Clear location")}</button></>}
      </div>
      {location && <p className="emergency-coordinate">{location}</p>}
      <p role="status">{t(locationStatus)}</p>
    </section>
    <NearbyFacilities key={position ? position.latitude + ',' + position.longitude : 'unset'} position={position}/>
    <section className="feature-card" aria-labelledby="emergency-check-in">
      <h2 id="emergency-check-in">{t("Check in with someone you trust")}</h2>
      <p>Prepare a message and choose the recipient in your messaging app.</p>
      {location && <label className="check-inline"><input type="checkbox" checked={includeLocation} onChange={event => setIncludeLocation(event.target.checked)}/> Include my displayed coordinates</label>}
      <div className="emergency-actions"><button type="button" onClick={shareCheckIn}>{t("Share a check-in")}</button></div>
      <p role="status">{t(checkInStatus)}</p>
    </section>
    <section className="feature-card" aria-labelledby="emergency-offline">
      <h2 id="emergency-offline">{t("Low-data and offline access")}</h2>
      <p>The text-only reference contains emergency numbers and basic guidance. Live warnings and directories need a connection.</p>
      <div className="emergency-actions">
        <a className="button" href="/emergency-offline.html">{t("Open text-only reference")}</a>
        <button type="button" onClick={saveOffline} disabled={saving}>{t("Save emergency reference")}</button>
      </div>
      <p role="status">{t(offlineStatus)}</p>
    </section>
  </>;
}
