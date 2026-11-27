'use client';

import { useEffect, useRef, useState } from 'react';
import { z } from 'zod';
import { api } from '../../lib/api/journeyApi';
import { formatTimestamp } from '../../lib/utils/dateUtils';
import { safeSourceUrl } from '../../types/hazard';

const categories = {
  HOSPITAL: 'Hospitals and medical centers',
  FIRE: 'Fire and EMS stations',
  POLICE: 'Police stations',
} as const;
type Category = keyof typeof categories;

const time = z.string().datetime({ offset: true });
const reportSchema = z.object({
  status: z.enum(['AVAILABLE', 'PARTIAL', 'WARNING_UNAVAILABLE', 'BOUNDARY_UNSUPPORTED', 'SOURCE_BUSY', 'SOURCE_UNAVAILABLE']),
  category: z.enum(['HOSPITAL', 'FIRE', 'POLICE']),
  warning: z.object({ title: z.string(), sourceUrl: z.string(), issuedAt: time, updatedAt: time, expiresAt: time, retrievedAt: time }).nullable(),
  inventoryAttribution: z.string(),
  inventorySourceUrl: z.string().nullable(),
  inventoryRetrievedAt: time.nullable(),
  assessedAt: time,
  intersectingRecords: z.number().int().nonnegative().max(500).nullable(),
  facilities: z.array(z.object({
    id: z.number().int().positive(), name: z.string(), address: z.string(),
    longitude: z.number().min(-180).max(180), latitude: z.number().min(-90).max(90), sourceDate: time.nullable(),
  })).max(500),
}).refine(report => report.status === 'AVAILABLE' || report.status === 'PARTIAL'
  ? report.intersectingRecords === report.facilities.length
    && report.warning !== null && report.inventorySourceUrl !== null && report.inventoryRetrievedAt !== null
  : report.intersectingRecords === null && report.facilities.length === 0);
type Report = z.infer<typeof reportSchema>;

const unavailable = {
  WARNING_UNAVAILABLE: 'The warning could not be verified as current. Refresh the source timeline to check its status.',
  BOUNDARY_UNSUPPORTED: 'This warning boundary is outside the supported overlay bounds.',
  SOURCE_BUSY: 'The facility directory is busy. Try the check again shortly.',
  SOURCE_UNAVAILABLE: 'The facility directory is unavailable. The overlap count remains unknown.',
} as const;

function downloadReport(report: Report) {
  const payload = JSON.stringify({
    method: 'USGS facility points on or inside an official NWS alert polygon',
    limitations: [
      'Source records represent selected facilities and may be incomplete.',
      'Overlap describes position inside a warning area. Check with the relevant authority for facility availability.',
    ],
    ...report,
  }, null, 2);
  const url = URL.createObjectURL(new Blob([payload], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'custerra-facility-exposure.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function FacilityExposurePanel({ alertId }: { alertId: string }) {
  const [category, setCategory] = useState<Category>('HOSPITAL');
  const [report, setReport] = useState<Report | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => active.current?.abort(), []);

  async function check() {
    active.current?.abort();
    const controller = new AbortController();
    active.current = controller;
    setBusy(true);
    setReport(null);
    setMessage('');
    try {
      const query = new URLSearchParams({ alertId, category });
      const result = await api('intelligence/exposure/facilities?' + query, reportSchema, 'GET', undefined, controller.signal);
      if (!controller.signal.aborted) setReport(result);
    } catch {
      if (!controller.signal.aborted) setMessage('The facility check could not be completed. Try again when connected.');
    } finally {
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  const successful = report?.status === 'AVAILABLE' || report?.status === 'PARTIAL';
  return <details>
    <summary>Facilities within the warning area</summary>
    <p>This check shows mapped facility positions inside the official warning boundary. Contact the facility or local authority for current operating conditions.</p>
    <label>Facility type<select value={category} disabled={busy} onChange={event => {
      setCategory(event.target.value as Category);
      setReport(null);
      setMessage('');
    }}>
      {Object.entries(categories).map(([value, name]) => <option key={value} value={value}>{name}</option>)}
    </select></label>
    <button type="button" disabled={busy} onClick={() => void check()}>
      {busy ? 'Checking facility records…' : 'Check mapped facilities'}
    </button>
    {message && <p role="status">{message}</p>}
    {report && (report.status in unavailable) && <p role="status">{unavailable[report.status as keyof typeof unavailable]}</p>}
    {report && successful && <>
      <p role="status"><strong>{report.status === 'PARTIAL' && report.intersectingRecords === 0
        ? 'No mapped facilities returned in the incomplete check'
        : (report.status === 'PARTIAL' ? 'At least ' : '') + report.intersectingRecords
          + (report.intersectingRecords === 1 ? ' mapped facility' : ' mapped facilities') + ' within the warning area'}</strong></p>
      {report.status === 'PARTIAL' && <p>Some directory records were skipped or the provider limit was reached. This count is incomplete.</p>}
      <p>{report.inventorySourceUrl
        ? <a href={safeSourceUrl(report.inventorySourceUrl)} target="_blank" rel="noreferrer">{report.inventoryAttribution}</a>
        : report.inventoryAttribution}
        {report.inventoryRetrievedAt && <> Retrieved {formatTimestamp(report.inventoryRetrievedAt)}.</>}
      </p>
      {report.warning && <p><a href={safeSourceUrl(report.warning.sourceUrl)} target="_blank" rel="noreferrer">{report.warning.title}</a>
        {' · warning issued ' + formatTimestamp(report.warning.issuedAt) + ' · expires ' + formatTimestamp(report.warning.expiresAt)}</p>}
      {report.facilities.length > 0 && <ul>{report.facilities.slice(0, 15).map(facility => <li key={facility.id}>
        {facility.name}{facility.address && ' · ' + facility.address}
        {facility.sourceDate && <div className="timestamp">Record loaded by USGS {formatTimestamp(facility.sourceDate)}</div>}
      </li>)}</ul>}
      {report.facilities.length > 15 && <p>The download includes all {report.facilities.length} returned records.</p>}
      <button type="button" onClick={() => downloadReport(report)}>Download overlap report</button>
    </>}
  </details>;
}
