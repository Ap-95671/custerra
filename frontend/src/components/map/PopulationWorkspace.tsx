'use client';

import dynamic from 'next/dynamic';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { z } from 'zod';
import { api } from '../../lib/api/journeyApi';
import { polygonSchema } from '../../types/historicalEvidence';
import { useLocale } from '../../lib/i18n/locale';
import { safeSourceUrl } from '../../types/hazard';
import AirportExposure from './AirportExposure';
import type { EvidenceLayer } from './EvidenceMap';

const EvidenceMap = dynamic(() => import('./EvidenceMap'), { ssr: false });
const endpoint = 'intelligence/exposure/population';
const datasetSchema = z.object({
  id: z.string(), geography: z.string(), populationYear: z.number(), source: z.string(),
  productUrl: z.string(), licenseUrl: z.string(), version: z.string(), sourceSha256: z.string(),
  sourceResolutionArcSeconds: z.number(), gridResolutionArcSeconds: z.number(), alpha: z.boolean(),
  extent: z.object({ west: z.number(), south: z.number(), east: z.number(), north: z.number() }),
});
const reportSchema = z.object({
  method: z.literal('population-fractional-area-v1'),
  classification: z.literal('POTENTIAL_EXPOSURE'),
  dataset: datasetSchema,
  estimatedPeople: z.number().nullable(), mappedCells: z.number(), missingCells: z.number(), mappedAreaKm2: z.number(),
  maskedAreaKm2: z.number(), outsideRasterKm2: z.number(), mappedAreaFraction: z.number(),
  extendsBeyondGrid: z.boolean(), coverage: z.enum(['OUTSIDE_DATASET', 'NO_MAPPED_CELLS', 'PARTIAL', 'MAPPED_CELLS']),
});
const comparisonSchema = z.object({ aggregation: z.literal('PER_DATASET'), reports: z.array(reportSchema) });
type Footprint = z.infer<typeof polygonSchema>;
const colors = ['#d59d5c', '#4ea5c9', '#ba82cc'] as const;
const countryNames = { Nepal: 'Nepal', Bhutan: 'Bhutan', India: 'India' } as const;

export default function PopulationWorkspace() {
  const { locale, t } = useLocale();
  const [result, setResult] = useState<{ data: z.infer<typeof comparisonSchema>; input: Footprint }>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<'geometry' | 'request' | null>(null);
  const [catalogFailed, setCatalogFailed] = useState(false);
  const [datasets, setDatasets] = useState<z.infer<typeof datasetSchema>[]>([]);
  const [dataset, setDataset] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    void api(`${endpoint}/datasets`, z.array(datasetSchema), 'GET', undefined, controller.signal)
      .then(setDatasets).catch(() => { if (!controller.signal.aborted) setCatalogFailed(true); });
    return () => controller.abort();
  }, []);

  async function run(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setResult(undefined);
    try {
      const text = String(new FormData(event.currentTarget).get('geometry'));
      const parsed = JSON.parse(text);
      const input = polygonSchema.parse(parsed?.type === 'Feature' ? parsed.geometry : parsed);
      const data = await api(`${endpoint}/compare`, comparisonSchema, 'POST', {
        footprint: input, datasets: dataset ? [dataset] : [],
      });
      setResult({ input, data });
    } catch (failure) {
      setError(failure instanceof SyntaxError || failure instanceof z.ZodError ? 'geometry' : 'request');
    } finally { setBusy(false); }
  }

  function download() {
    if (!result) return;
    const file = new Blob([JSON.stringify({ ...result.data, footprint: result.input }, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(file);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'custerra-potential-population-exposure.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }

  const layers = useMemo<EvidenceLayer[]>(() => {
    if (!result) return [];
    return [{ geometry: result.input, color: '#64895d' }, ...result.data.reports.map((report, index): EvidenceLayer => {
      const { west, east, north, south } = report.dataset.extent;
      const bounds: GeoJSON.Polygon = {
        type: 'Polygon', coordinates: [[[west, south], [east, south], [east, north], [west, north], [west, south]]],
      };
      return { color: colors[index], dashed: true, geometry: bounds };
    })];
  }, [result]);
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
  const percent = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 1 });

  return <main className="feature-page simulation-workspace">
    <div className="page-heading"><h1>{t('Potential population exposure')}</h1></div>
    <p>{t('Estimate how many modeled residents fall within a supplied hazard footprint using WorldPop. Confirmed losses require separate evidence.')}</p>
    <section className="feature-card">
      <h2>{t('Hazard footprint')}</h2>
      <form onSubmit={run}><fieldset disabled={busy}>
        <label>{t('Population dataset')}<select value={dataset} onChange={event => {
          setDataset(event.target.value); setResult(undefined); setError(null);
        }}>
          <option value="">{t('Find datasets by footprint')}</option>
          {datasets.map(row => <option key={row.id} value={row.id}>
            {t(countryNames[row.geography as keyof typeof countryNames] ?? row.geography)} · {row.populationYear} · {row.version}
          </option>)}
        </select></label>
        {catalogFailed && <p role="status">{t('The dataset list is unavailable. Geographic discovery is still available in the calculation.')}</p>}
        <label>{t('GeoJSON geometry')}<textarea name="geometry" required rows={8} maxLength={250_000} spellCheck={false} /></label>
        <p>{t('Paste a Polygon, MultiPolygon, or a Feature containing one. Use WGS84 coordinates in longitude, latitude order.')}</p>
        <button className="primary">{t('Calculate potential exposure')}</button>
      </fieldset></form>
      {busy && <p role="status">{t('Comparing the footprint with the population grid…')}</p>}
      {error && <p role="alert">{error === 'geometry'
        ? t('Provide a valid WGS84 GeoJSON Polygon or MultiPolygon in longitude, latitude order.')
        : t('The exposure calculation could not be completed. Check the geometry and try again.')}</p>}
    </section>
    {result && <section className="feature-card">
      <h2>{t('WorldPop estimates')}</h2>
      <p>{t('A cell contributes in proportion to the area inside the footprint. People are assumed to be distributed uniformly within each cell.')}</p>
      <p>{t('The map shows the footprint in green and dataset bounds in dashed outlines. Bounds include masked areas.')}</p>
      <EvidenceMap layers={layers} label={t('Hazard footprint and population dataset bounds')} />
      <p>{t('Estimates use historical population models. Compare regional results individually because coverage and model versions differ.')}</p>
      {result.data.reports.length === 0 && <p role="status">{t('No population dataset bounds intersect this footprint.')}</p>}
      {result.data.reports.map((report, index) => <article key={report.dataset.id}>
        <h3><span aria-hidden="true" style={{ color: colors[index] }}>─ </span>
          {t(countryNames[report.dataset.geography as keyof typeof countryNames] ?? report.dataset.geography)} · {report.dataset.version}
        </h3>
        <p><strong>{report.estimatedPeople === null ? t('No population estimate for this footprint')
          : <>{number.format(report.estimatedPeople)} {t('modeled residents in mapped cells')}</>}</strong></p>
        <dl>
          <div><dt>{t('Footprint area with mapped cells')}</dt><dd>{percent.format(report.mappedAreaFraction)}</dd></div>
          <div><dt>{t('Mapped area')}</dt><dd>{number.format(report.mappedAreaKm2)} km²</dd></div>
          <div><dt>{t('Masked area')}</dt><dd>{number.format(report.maskedAreaKm2)} km²</dd></div>
          <div><dt>{t('Area outside the raster')}</dt><dd>{number.format(report.outsideRasterKm2)} km²</dd></div>
          <div><dt>{t('Source resolution')}</dt><dd>{number.format(report.dataset.sourceResolutionArcSeconds)}″</dd></div>
          <div><dt>{t('Analysis grid resolution')}</dt><dd>{number.format(report.dataset.gridResolutionArcSeconds)}″</dd></div>
        </dl>
        {report.dataset.alpha && <p>{t('India uses the WorldPop R2025A v1 alpha release. Estimates may change as WorldPop updates the model.')}</p>}
        <p><a href={safeSourceUrl(report.dataset.productUrl)}>{report.dataset.source}</a> · <a href={safeSourceUrl(report.dataset.licenseUrl)}>CC BY 4.0</a></p>
      </article>)}
      <button onClick={download}>{t('Download exposure report')}</button>
      <AirportExposure footprint={result.input} />
    </section>}
  </main>;
}
