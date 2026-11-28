'use client';

import dynamic from 'next/dynamic';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { z } from 'zod';
import { api } from '../../lib/api/journeyApi';
import { useLocale } from '../../lib/i18n/locale';
import { safeSourceUrl } from '../../types/hazard';
import { floodDetailSchema, floodRouteSchema, floodSceneSchema, timedWaypointsSchema } from '../../types/historicalEvidence';
import AirportExposure from '../map/AirportExposure';
import type { EvidenceLayer } from '../map/EvidenceMap';

const EvidenceMap = dynamic(() => import('../map/EvidenceMap'), { ssr: false });
const endpoint = 'intelligence/historical-floods';
const extentColors = ['#418cbe', '#bd6ba7'];
const exposureSchema = z.object({ coverage: z.enum(['FOOTPRINT_UNAVAILABLE', 'NO_POPULATION_DATASET', 'ASSESSED']),
  population: z.array(z.object({ dataset: z.object({ geography: z.string() }), estimatedPeople: z.number().nullable() })) });

export default function HistoricalFloodWorkspace() {
  const { dateTime, locale, t } = useLocale();
  const [scenes, setScenes] = useState<z.infer<typeof floodDetailSchema>[]>([]);
  const [selected, setSelected] = useState<number>();
  const [route, setRoute] = useState<z.infer<typeof floodRouteSchema>>();
  const [showBoth, setShowBoth] = useState(true);
  const [busy, setBusy] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [routeError, setRouteError] = useState(false);
  const [exposure, setExposure] = useState<{ id: number; data: z.infer<typeof exposureSchema> }>();
  useEffect(() => {
    const controller = new AbortController();
    void api(endpoint, z.array(floodSceneSchema), 'GET', undefined, controller.signal)
      .then(items => Promise.all(items.map(item => api(`${endpoint}/${item.id}`, floodDetailSchema, 'GET', undefined, controller.signal))))
      .then(items => { setScenes(items); setSelected(items[0]?.scene.id); })
      .catch(() => { if (!controller.signal.aborted) setLoadError(true); });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (selected === undefined) return;
    const controller = new AbortController();
    void api(`${endpoint}/${selected}/exposure`, exposureSchema, 'GET', undefined, controller.signal)
      .then(data => setExposure({ id: selected, data })).catch(() => {});
    return () => controller.abort();
  }, [selected]);

  const layers = useMemo<EvidenceLayer[]>(() => scenes.flatMap((row, index) => {
    const result: EvidenceLayer[] = [];
    if (index === 0) result.push({ geometry: row.boundary, color: '#718376', dashed: true });
    if (showBoth || row.scene.id === selected)
      result.push(...row.footprints.map(geometry => ({ geometry, color: extentColors[index % extentColors.length] })));
    return result;
  }), [scenes, selected, showBoth]);

  async function assess(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (selected === undefined) return;
    setBusy(true);
    setRoute(undefined);
    setRouteError(false);
    try {
      const value = JSON.parse(String(new FormData(event.currentTarget).get('waypoints')));
      const points = timedWaypointsSchema.parse(value);
      setRoute(await api(`${endpoint}/${selected}/route`, floodRouteSchema, 'POST', points));
    } catch {
      setRouteError(true);
    } finally {
      setBusy(false);
    }
  }

  function label(status: z.infer<typeof floodRouteSchema>['segments'][number]['status']) {
    switch (status) {
      case 'MAPPED_INTERSECTION': return t('Intersects the mapped flood');
      case 'TOUCHES_MAPPED_BOUNDARY': return t('Touches the mapped boundary');
      case 'NEAR_MAPPED_FLOOD': return t('Near the mapped flood');
      case 'NO_MAPPED_INTERSECTION': return t('No mapped intersection');
      case 'OUTSIDE_SCENE_WINDOW': return t('Outside the acquisition window');
      case 'OUTSIDE_NOMINAL_AREA': return t('Outside the analysis boundary');
      case 'FOOTPRINT_UNAVAILABLE': return t('Flood footprint unavailable');
    }
  }

  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
  const current = scenes.find(row => row.scene.id === selected)?.scene;
  return <main className="feature-page simulation-workspace">
    <div className="page-heading"><h1>{t('Historical flood footprints')}</h1></div>
    <p>{t('Compare archived flood delineations. For current conditions, consult current official warnings.')}</p>
    {loadError && <p role="alert">{t('The historical flood archive is unavailable.')}</p>}
    {current && <>
      <section className="feature-card">
        <h2>{current.area}</h2>
        <fieldset disabled={busy}>
          <label>{t('Flood acquisition')}<select value={selected} onChange={event => {
            setSelected(Number(event.target.value)); setRoute(undefined); setRouteError(false);
          }}>
            {scenes.map(({ scene }) => <option key={scene.id} value={scene.id}>{dateTime(scene.acquiredAt)}</option>)}
          </select></label>
          <label><input type="checkbox" checked={showBoth} onChange={event => setShowBoth(event.target.checked)} /> {t('Compare mapped extents')}</label>
        </fieldset>
        <EvidenceMap layers={layers} label={t('Historical flood extent map')} />
        <ul>
          {scenes.map(({ scene }, index) => (showBoth || scene.id === selected) && <li key={scene.id}>
            <span aria-hidden="true" style={{ color: extentColors[index % extentColors.length] }}>● </span>
            {dateTime(scene.acquiredAt)} · {scene.sensor} · {t('Version')} {scene.version}
          </li>)}
        </ul>
        <p>{t('The dashed outline marks the analysis area. Differences between products may reflect processing or data quality.')}</p>
        {!current.sourceImageryAvailable && <p>{t('Source satellite imagery is unavailable for this comparison.')}</p>}
        {!current.qualityMaskAvailable && <p>{t('This archive does not provide a quality mask for the selected footprint.')}</p>}
        {!current.footprintAvailable && <p>{t('Flood footprint unavailable')}</p>}
        <p>{t('Product delivered')} {dateTime(current.deliveredAt)} · {current.processingMethods.join(', ')}</p>
        <p><a href={safeSourceUrl(current.sourceUrl)}>{current.attribution}</a> · <a href={safeSourceUrl(current.productUrl)}>{t('Original product')}</a></p>
        <h3>{t('Potential population exposure')}</h3>
        {exposure?.id === current.id && exposure.data.coverage === 'NO_POPULATION_DATASET' && <p>{t('No population dataset covers this flood footprint.')}</p>}
        {exposure?.id === current.id && exposure.data.coverage === 'FOOTPRINT_UNAVAILABLE' && <p>{t('Flood footprint unavailable')}</p>}
        {exposure?.id === current.id && exposure.data.population.map(row => <p key={row.dataset.geography}>
          {row.dataset.geography} · {row.estimatedPeople === null ? t('No population estimate for this footprint') : number.format(row.estimatedPeople)}
        </p>)}
        {current.footprintAvailable && <AirportExposure key={current.id} scene={current.id} />}
      </section>
      <section className="feature-card">
        <h2>{t('Historical route assessment')}</h2>
        <p>{t('Use recorded waypoint times to compare the route with the selected acquisition. A mapped intersection does not establish a road closure.')}</p>
        <form onSubmit={assess}><fieldset disabled={busy}>
          <label>{t('Timed route JSON')}<textarea name="waypoints" rows={5} maxLength={24_000} required spellCheck={false} /></label>
          <p>{t('Enter 2 to 100 points with longitude, latitude and an ISO timestamp in the at field.')}</p>
          <button className="primary">{t('Assess historical route')}</button>
        </fieldset></form>
        {busy && <p role="status">{t('Checking timed route segments…')}</p>}
        {routeError && <p role="alert">{t('The route could not be assessed. Check the coordinates and timestamps.')}</p>}
        {route && <>
          <p>±{route.comparisonWindowMinutes} {t('minutes from acquisition')} · {route.nearDistanceMetres} m {t('nearby distance threshold')}</p>
          <h3>{t('Route segments')}</h3>
          <ol>{route.segments.map(segment => <li key={segment.index}>{label(segment.status)}
            {segment.lengthWithinMetres !== null && <> · {number.format(segment.lengthWithinMetres)} m {t('inside the mapped flood')}</>}
            {segment.closestMappedMetres !== null && segment.closestMappedMetres > 0 && <> · {number.format(segment.closestMappedMetres)} m {t('to the mapped flood')}</>}
          </li>)}</ol>
          <h3>{t('Waypoints')}</h3>
          <ol>{route.waypoints.map(waypoint => <li key={waypoint.index}>{label(waypoint.status)}</li>)}</ol>
        </>}
      </section>
    </>}
    {!loadError && !current && <p role="status">{t('No historical scene is currently available.')}</p>}
  </main>;
}
