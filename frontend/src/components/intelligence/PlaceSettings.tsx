import { useState, type FormEvent } from 'react';
import { useLocale } from '../../lib/i18n/locale';
import Link from 'next/link';
import type { z } from 'zod';
import { displayLabel } from '../../lib/utils/displayLabels';
import { watchHazards, watchSeverities, type savedLocationSchema } from '../../types/intelligence';

export type Place = z.infer<typeof savedLocationSchema>;
export type PlaceSettingsInput = Pick<Place, 'name' | 'radiusKm' | 'days' | 'notificationsOptIn' | 'hazardTypes' | 'minimumSeverity' | 'pushPreferences'>;
const severityLabels = { UNKNOWN: 'Any severity', LOW: 'Minor or higher', MODERATE: 'Moderate or higher', HIGH: 'Severe or higher', CRITICAL: 'Extreme only' };

export default function PlaceSettings({ place, busy, onSave }: { place: Place; busy: boolean; onSave: (input: PlaceSettingsInput) => void }) {
  const { t } = useLocale();

  const [pushEnabled, setPushEnabled] = useState(place.pushPreferences.enabled);
  const [quietHoursEnabled, setQuietHoursEnabled] = useState(place.pushPreferences.quietHours !== null);
  const [scheduleError, setScheduleError] = useState('');
  const quietHours = place.pushPreferences.quietHours;
  const localZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const zoneId = quietHours?.zoneId ?? localZone ?? 'UTC';
  const timeZones = Array.from(new Set(['UTC', zoneId, ...(Intl.supportedValuesOf?.('timeZone') ?? [])]));

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const quietHours = quietHoursEnabled ? {
      start: String(data.get('quietStart')), end: String(data.get('quietEnd')), zoneId: String(data.get('quietZone')),
    } : null;
    if (quietHours && quietHours.start === quietHours.end) {
      setScheduleError('Choose different start and end times for quiet hours.');
      return;
    }
    setScheduleError('');
    onSave({ name: String(data.get('name')), radiusKm: Number(data.get('radius')), days: Number(data.get('days')),
      notificationsOptIn: data.has('notifications'), hazardTypes: data.getAll('hazards') as Place['hazardTypes'],
      minimumSeverity: data.get('severity') as Place['minimumSeverity'],
      pushPreferences: { enabled: pushEnabled, quietHours,
        allowCriticalDuringQuietHours: pushEnabled && quietHoursEnabled && data.has('allowCritical') } });
  }

  return <details>
    <summary>Edit place and alert preferences</summary>
    <form onSubmit={submit}><fieldset disabled={busy}>
      <div className="feature-fields">
        <label>Saved place name<input name="name" required maxLength={80} defaultValue={place.name}/></label>
        <label>Monitoring radius (km)<input name="radius" type="number" min="1" max="1000" step="any" required defaultValue={place.radiusKm}/></label>
        <label>Lookback (days)<input name="days" type="number" min="1" max="30" required defaultValue={place.days}/></label>
        <label>Minimum alert severity<select name="severity" defaultValue={place.minimumSeverity}>
          {watchSeverities.map(severity => <option key={severity} value={severity}>{severityLabels[severity]}</option>)}
        </select></label>
      </div>
      <label className="check-inline"><input type="checkbox" name="notifications" defaultChecked={place.notificationsOptIn}/> Send matching official alert changes to the inbox</label>
      <fieldset>
        <legend>{t("Browser delivery")}</legend>
        <label className="check-inline"><input type="checkbox" checked={pushEnabled}
          onChange={event => setPushEnabled(event.target.checked)}/> Send browser alerts for this place</label>
        <p>Browser alerts require monitoring, inbox alerts and a subscribed browser. <Link href="/alerts">Manage browser delivery</Link>.</p>
        <label className="check-inline"><input type="checkbox" checked={quietHoursEnabled}
          onChange={event => { setQuietHoursEnabled(event.target.checked); setScheduleError(''); }}/> Mute browser alerts during quiet hours</label>
        {quietHoursEnabled && <>
          <div className="feature-fields">
            <label>Quiet hours start<input type="time" name="quietStart" required defaultValue={quietHours?.start ?? '22:00'}/></label>
            <label>Quiet hours end<input type="time" name="quietEnd" required defaultValue={quietHours?.end ?? '07:00'}/></label>
            <label>Quiet hours time zone<select name="quietZone" defaultValue={zoneId}>{timeZones.map(zone =>
              <option key={zone} value={zone}>{zone.replaceAll('_', ' ').replaceAll('/', ' / ')}</option>)}</select></label>
          </div>
          <label className="check-inline"><input type="checkbox" name="allowCritical" disabled={!pushEnabled}
            defaultChecked={place.pushPreferences.allowCriticalDuringQuietHours}/> Allow extreme official alerts during quiet hours</label>
          <p>Muted alerts stay in the inbox. Extreme alerts still follow your delivery and hazard preferences.</p>
        </>}
        {scheduleError && <p role="alert">{scheduleError}</p>}
      </fieldset>
      <fieldset><legend>{t("Hazards to include")}</legend>
        <p>Leave all unchecked to include every hazard reported by the alert feed. Account notification preferences also apply.</p>
        <div className="feature-fields">{watchHazards.map(hazard => <label className="check-inline" key={hazard}>
          <input type="checkbox" name="hazards" value={hazard} defaultChecked={place.hazardTypes.includes(hazard)}/> {displayLabel(hazard)}
        </label>)}</div>
      </fieldset>
      <button type="submit">Save place preferences</button>
    </fieldset></form>
  </details>;
}
