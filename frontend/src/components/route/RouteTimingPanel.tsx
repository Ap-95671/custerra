'use client';

import { useState } from 'react';
import { useLocale } from '../../lib/i18n/locale';
import type { RouteExposure } from '../../types/intelligence';
import { warningTiming } from '../../lib/utils/routeTiming';
import { safeSourceUrl } from '../../types/hazard';

const labels = {
  overlaps: 'Published validity overlaps part of the estimated trip window.',
  before: 'The estimated trip ends before this notice’s published start.',
  after: 'The estimated departure follows this notice’s published end.',
  unavailable: 'Published validity is insufficient for a time comparison.',
};

export default function RouteTimingPanel({ exposure, duration }: { exposure: RouteExposure; duration: number }) {
  const [departure, setDeparture] = useState('');
  const { dateTime } = useLocale();
  const matches = exposure.items.filter(item => item.spatial.intersects && (item.event.source === 'NWS' || item.event.source === 'SACHET'));
  const when = Date.parse(departure);
  const elapsed = Number.isFinite(when) ? when + duration*1000 : null;
  return <details>
    <summary>Compare warning times with your trip</summary>
    <p>Estimate a travel window from the routing provider’s duration. The comparison uses retrieved warning times. Check the issuing authority for revisions or extensions before travel.</p>
    <label>Departure in your local time<input type="datetime-local" value={departure} onChange={event => setDeparture(event.target.value)} /></label>
    {elapsed !== null && <>
      <p>Estimated arrival {dateTime(new Date(elapsed).toISOString())}. Warning snapshot retrieved in the source-area check at {dateTime(exposure.assessedAt)}.</p>
      {!matches.length ? <p>No intersecting official source polygons were returned for this route.</p> : <ul>{matches.map(item => (
        <li key={item.event.source + item.event.id}><a href={safeSourceUrl(item.event.sourceUrl)}>{item.event.title}</a> · {labels[warningTiming(item,when,duration)]}</li>
      ))}</ul>}
    </>}
  </details>;
}
