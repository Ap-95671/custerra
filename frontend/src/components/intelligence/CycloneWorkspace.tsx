'use client';

import dynamic from 'next/dynamic';
import { useEffect, useMemo, useState } from 'react';
import { z } from 'zod';
import { api } from '../../lib/api/journeyApi';
import { useLocale } from '../../lib/i18n/locale';
import { safeSourceUrl } from '../../types/hazard';
import { polygonSchema } from '../../types/historicalEvidence';
import type { EvidenceLayer } from '../map/EvidenceMap';

const EvidenceMap = dynamic(() => import('../map/EvidenceMap'), { ssr: false });
const endpoint = 'intelligence/cyclones';
const time = z.iso.datetime({ offset: true });
const pointSchema = z.object({ at: time, longitude: z.number(), latitude: z.number() });
const productSchema = z.object({ kind: z.string(), revision: z.string(), issuedAt: time, sourceUrl: z.string() });
const liveSchema = z.object({
  status: z.enum(['DISABLED', 'UNAVAILABLE', 'NO_ACTIVE_STORMS_LISTED', 'SOURCE_SNAPSHOT']),
  sourceUrl: z.string(), retrievedAt: time.nullable(),
  storms: z.array(z.object({ id: z.string(), name: z.string(), basin: z.string(), classification: z.string(), updatedAt: time,
    freshness: z.enum(['RECENT', 'STALE']), reportedCenter: pointSchema.nullable(), products: z.array(productSchema) })),
});
const advisorySchema = z.object({ stormId: z.string(), name: z.string(), revision: z.string(), issuedAt: time, advisoryUrl: z.string() });
const geometrySchema = z.object({
  advisory: advisorySchema, status: z.enum(['HISTORICAL_ADVISORY', 'CURRENT_ADVISORY']),
  observed: pointSchema.nullable(), forecast: z.array(pointSchema), cone: polygonSchema.nullable(),
  trackSourceUrl: z.string().nullable(), coneSourceUrl: z.string().nullable(),
});
type Selection = { mode: 'archive' | 'active'; storm: string; revision: string };
const observedColor = '#769e73';
const forecastColor = '#c17649';
const coneColor = '#628fc5';

export default function CycloneWorkspace() {
  const { t, dateTime } = useLocale();
  const [live, setLive] = useState<z.infer<typeof liveSchema>>();
  const [archive, setArchive] = useState<z.infer<typeof advisorySchema>[]>([]);
  const [liveError, setLiveError] = useState(false);
  const [archiveError, setArchiveError] = useState(false);
  const [geometryError, setGeometryError] = useState(false);
  const [selection, setSelection] = useState<Selection>();
  const [geometry, setGeometry] = useState<z.infer<typeof geometrySchema>>();

  useEffect(() => {
    const controller = new AbortController();
    const read = () => void api(`${endpoint}/active`, liveSchema, 'GET', undefined, controller.signal)
      .then(data => { setLive(data); setLiveError(false); })
      .catch(() => { if (!controller.signal.aborted) setLiveError(true); });
    read();
    const refresh = window.setInterval(read, 180_000);
    void api(`${endpoint}/archive`, z.array(advisorySchema), 'GET', undefined, controller.signal)
      .then(setArchive).catch(() => { if (!controller.signal.aborted) setArchiveError(true); });
    return () => { controller.abort(); window.clearInterval(refresh); };
  }, []);

  useEffect(() => {
    if (!selection) return;
    const controller = new AbortController();
    const { mode, storm, revision } = selection;
    void api(`${endpoint}/${mode}/${encodeURIComponent(storm)}/${encodeURIComponent(revision)}`, geometrySchema, 'GET', undefined, controller.signal)
      .then(setGeometry).catch(() => { if (!controller.signal.aborted) setGeometryError(true); });
    return () => controller.abort();
  }, [selection]);

  const selectedActive = selection?.mode !== 'active' || !liveError && live?.storms.some(storm => storm.id === selection.storm
    && storm.freshness === 'RECENT' && storm.products.some(product => product.kind === 'forecastTrack' && product.revision === selection.revision));
  const shown = selectedActive ? geometry : undefined;
  const layers = useMemo<EvidenceLayer[]>(() => {
    if (!shown) return [];
    const initial = shown.observed ?? shown.forecast[0];
    const anchor = initial?.longitude ?? 0;
    const unwrap = (longitude: number) => anchor + ((longitude - anchor + 540) % 360) - 180;
    const coordinates = (point: z.infer<typeof pointSchema>) => [unwrap(point.longitude), point.latitude];
    const ring = (points: readonly [number, number][]) => points.map(([longitude, latitude]) => [unwrap(longitude), latitude]);
    const mapped: EvidenceLayer[] = [];
    if (shown.cone) {
      const cone = shown.cone;
      const shape: GeoJSON.Polygon | GeoJSON.MultiPolygon = cone.type === 'Polygon'
        ? { type: 'Polygon', coordinates: cone.coordinates.map(ring) }
        : { type: 'MultiPolygon', coordinates: cone.coordinates.map(polygon => polygon.map(ring)) };
      mapped.push({ geometry: shape, color: coneColor });
    }
    const track = [...(shown.observed ? [shown.observed] : []), ...shown.forecast];
    if (track.length > 1) mapped.push({
      geometry: { type: 'LineString', coordinates: track.map(coordinates) } as GeoJSON.LineString, color: forecastColor, dashed: true,
    });
    for (const point of shown.forecast) mapped.push({
      geometry: { type: 'Point', coordinates: coordinates(point) } as GeoJSON.Point, color: forecastColor,
    });
    if (shown.observed) mapped.push({
      geometry: { type: 'Point', coordinates: coordinates(shown.observed) } as GeoJSON.Point, color: observedColor,
    });
    return mapped;
  }, [shown]);

  function select(next: Selection) {
    setSelection(next);
    setGeometry(undefined);
    setGeometryError(false);
  }

  function productName(kind: string) {
    switch (kind) {
      case 'publicAdvisory': return t('Public advisory');
      case 'forecastAdvisory': return t('Forecast advisory');
      case 'forecastDiscussion': return t('Forecast discussion');
      case 'forecastTrack': return t('Forecast track');
      default: return t('Forecast uncertainty cone');
    }
  }

  return <main className="feature-page simulation-workspace">
    <div className="page-heading"><h1>{t('Cyclone advisories')}</h1></div>
    <p>{t('Official National Hurricane Center advisories cover the Atlantic and the eastern and central Pacific.')}</p>
    <section className="feature-card">
      <h2>{t('Active cyclone advisories')}</h2>
      {(liveError || live?.status === 'UNAVAILABLE') && <p role="status">{t('The current NOAA catalogue is unavailable.')}</p>}
      {!liveError && live?.status === 'DISABLED' && <p>{t('Current NOAA updates are disabled in this environment.')}</p>}
      {!liveError && live?.status === 'NO_ACTIVE_STORMS_LISTED' && <p>{t('NOAA listed no active storms at the time of retrieval.')}</p>}
      {!liveError && live?.retrievedAt && <p>{t('Source checked')} {dateTime(live.retrievedAt)}</p>}
      {!liveError && live?.storms.map(storm => <article key={storm.id}>
        <h3>{storm.name} · {storm.basin}</h3>
        <p>{t('Source updated')} {dateTime(storm.updatedAt)} · {storm.id.toUpperCase()}</p>
        {storm.freshness === 'STALE' && <p>{t('The latest published advisory is stale. Check NOAA for current guidance.')}</p>}
        <ul>{storm.products.map(product => <li key={product.kind}>
          <a href={safeSourceUrl(product.sourceUrl)}>{productName(product.kind)}</a> · {product.revision} · {dateTime(product.issuedAt)}
          {product.kind === 'forecastTrack' && storm.freshness === 'RECENT' && <> <button
            onClick={() => select({ mode: 'active', storm: storm.id, revision: product.revision })}>{t('View advisory map')}</button></>}
        </li>)}</ul>
      </article>)}
      <a href={safeSourceUrl(live?.sourceUrl ?? 'https://www.nhc.noaa.gov/')}>NOAA National Hurricane Center</a>
    </section>
    <section className="feature-card">
      <h2>{t('Historical advisory replay')}</h2>
      {archiveError && <p role="status">{t('The historical NOAA archive is unavailable.')}</p>}
      <ul>{archive.map(item => <li key={`${item.stormId}-${item.revision}`}>
        <button onClick={() => select({ mode: 'archive', storm: item.stormId, revision: item.revision })}>
          {item.name} · {t('Advisory')} {item.revision} · {dateTime(item.issuedAt)}
        </button>
      </li>)}</ul>
      {geometryError && <p role="status">{t('This advisory geometry is unavailable.')}</p>}
    </section>
    {shown && <section className="feature-card">
      <h2>{shown.advisory.name} · {t('Advisory')} {shown.advisory.revision}</h2>
      <p>{shown.status === 'HISTORICAL_ADVISORY' ? t('Historical advisory') : t('Current advisory')} · {dateTime(shown.advisory.issuedAt)}</p>
      {layers.length > 0 && <EvidenceMap layers={layers} label={t('Observed and forecast cyclone positions')} />}
      <p>{t('The blue cone shows uncertainty in the forecast centre track. Wind, surge and flooding can extend beyond the cone.')}</p>
      <p>{t('The green marker is the position reported at issuance. Orange markers show positions forecast for later times.')}</p>
      {!shown.cone && <p>{t('This advisory has no available cone geometry.')}</p>}
      {!shown.forecast.length && <p>{t('This advisory has no available forecast positions.')}</p>}
      {shown.observed && <p>{t('Reported position')} · {dateTime(shown.observed.at)} · {shown.observed.latitude.toFixed(2)}, {shown.observed.longitude.toFixed(2)}</p>}
      <ol>{shown.forecast.map(point => <li key={point.at}>{dateTime(point.at)} · {point.latitude.toFixed(2)}, {point.longitude.toFixed(2)}</li>)}</ol>
      <p><a href={safeSourceUrl(shown.advisory.advisoryUrl)}>{t('Original NOAA advisory')}</a>
        {shown.trackSourceUrl && <> · <a href={safeSourceUrl(shown.trackSourceUrl)}>{t('Forecast track')}</a></>}
        {shown.coneSourceUrl && <> · <a href={safeSourceUrl(shown.coneSourceUrl)}>{t('Forecast uncertainty cone')}</a></>}</p>
    </section>}
  </main>;
}
