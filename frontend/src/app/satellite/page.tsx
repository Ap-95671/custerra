import type { Metadata } from 'next';
import SatelliteWorkspace from '../../components/satellite/SatelliteWorkspace';
import { archiveStart, coordinate, isoDay } from '../../lib/maps/gibs';

export const metadata: Metadata = { title: 'Satellite imagery | Custerra' };

export default async function SatellitePage({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = await searchParams;
  const today = new Date().toISOString().slice(0, 10);
  const single = (key: string) => typeof query[key] === 'string' ? query[key] : undefined;
  const latitude = coordinate(single('latitude'), 90);
  const longitude = coordinate(single('longitude'), 180);
  const focused = latitude !== null && longitude !== null;
  const before = single('before') ?? '';
  const after = single('after') ?? '';
  const validDates = isoDay(before) && isoDay(after) && archiveStart <= before && before < after && after <= today;
  const polar = latitude !== null && Math.abs(latitude) > 85;
  return <SatelliteWorkspace key={JSON.stringify(query)} initial={{
    before: validDates ? before : '2025-06-30',
    after: validDates ? after : '2025-07-07',
    imagery: 'natural',
    overlay: '',
  }} latitude={focused ? Math.max(-85, Math.min(85, latitude)) : 30} longitude={focused ? longitude : -99.1}
    zoom={focused ? 9 : 6} today={today} polar={polar} invalidLinkedDates={Boolean(before || after) && !validDates} />;
}
