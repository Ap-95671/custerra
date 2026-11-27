'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { z } from 'zod';
import { api } from '../../lib/api/journeyApi';
import { shapeSchema } from '../../types/intelligence';
import { useLocale } from '../../lib/i18n/locale';
import { safeSourceUrl } from '../../types/hazard';

const defaultDataset = 'worldpop-npl-2020';
const endpoint = 'intelligence/exposure/population';
const datasetOption = z.object({ id: z.string(), geography: z.string(), populationYear: z.number() });

const reportSchema = z.object({
  method: z.literal('population-cell-centers-v1'),
  classification: z.literal('POTENTIAL_EXPOSURE'),
  dataset: z.object({ geography: z.string(), populationYear: z.number(), source: z.string(), productUrl: z.string(),
    licenseUrl: z.string(), version: z.string(), sourceSha256: z.string(), normalization: z.string(), extent: z.object({
      west: z.number(), south: z.number(), east: z.number(), north: z.number(),
    }) }),
  estimatedPeople: z.number().nullable(), mappedCells: z.number(), missingCells: z.number(), mappedAreaKm2: z.number(),
  extendsBeyondGrid: z.boolean(), coverage: z.enum(['OUTSIDE_DATASET', 'NO_MAPPED_CELL_CENTERS', 'PARTIAL', 'MAPPED_CELL_CENTERS']),
});

export default function PopulationWorkspace() {
  const { locale, t } = useLocale();
  const [result, setResult] = useState<{ data: z.infer<typeof reportSchema>; input: z.infer<typeof shapeSchema> }>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [datasets, setDatasets] = useState<z.infer<typeof datasetOption>[]>([]);
  const [dataset, setDataset] = useState(defaultDataset);
  useEffect(() => {
    const controller = new AbortController();
    void api(`${endpoint}/datasets`, z.array(datasetOption), 'GET', undefined, controller.signal)
      .then(rows => { if (!controller.signal.aborted) setDatasets(rows); }).catch(() => {});
    return () => controller.abort();
  }, []);

  async function run(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setResult(undefined);
    try {
      const text = String(new FormData(event.currentTarget).get('geometry'));
      const parsed = JSON.parse(text);
      const input = shapeSchema.parse(parsed?.type === 'Feature' ? parsed.geometry : parsed);
      if (input.type !== 'Polygon' && input.type !== 'MultiPolygon') throw new SyntaxError('Invalid geometry');
      const url = dataset === defaultDataset ? endpoint : `${endpoint}?dataset=${encodeURIComponent(dataset)}`;
      setResult({ input, data: await api(url,reportSchema,'POST',input) });
    } catch (failure) {
      setError(failure instanceof SyntaxError || failure instanceof z.ZodError
        ? 'Provide a valid WGS84 GeoJSON Polygon or MultiPolygon in longitude, latitude order.'
        : 'The exposure calculation could not be completed. Check the geometry and try again.');
    } finally { setBusy(false); }
  }

  function download() {
    if (!result) return;
    const file = new Blob([JSON.stringify({ ...result.data, footprint: result.input },null,2)], { type: 'application/json' });
    const url = URL.createObjectURL(file);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'custerra-potential-population-exposure.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url),10_000);
  }

  const formatter = new Intl.NumberFormat(locale,{ maximumFractionDigits: 1 });
  return <main className="feature-page simulation-workspace">
    <div className="page-heading"><h1>{t('Potential population exposure')}</h1></div>
    <p>{t('Estimate how many modeled residents fall within a supplied hazard footprint using WorldPop. Confirmed losses require separate evidence.')}</p>
    <section className="feature-card">
      <h2>Hazard footprint</h2>
      <form onSubmit={run}><fieldset disabled={busy}>
        {datasets.length > 1 && <label>{t('Population dataset')}<select value={dataset} onChange={event => {
          setDataset(event.target.value); setResult(undefined); setError('');
        }}>{datasets.map(row => <option key={row.id} value={row.id}>{t(row.geography)} · {row.populationYear}</option>)}</select></label>}
        <label>GeoJSON geometry<textarea name="geometry" required rows={8} maxLength={250_000} spellCheck={false} /></label>
        <p>Paste a Polygon, MultiPolygon, or a Feature containing one. Use WGS84 coordinates in longitude, latitude order.</p>
        <button className="primary">Calculate potential exposure</button>
      </fieldset></form>
      {busy && <p role="status">Comparing the footprint with the population grid…</p>}
      {error && <p role="alert">{error}</p>}
    </section>
    {result && <section className="feature-card">
      <h2>WorldPop estimate · {result.data.dataset.geography}, {result.data.dataset.populationYear}</h2>
      <p><strong>{result.data.estimatedPeople === null ? 'No population estimate for this footprint' : `${formatter.format(result.data.estimatedPeople)} modeled residents in mapped cells`}</strong></p>
      <p>{formatter.format(result.data.mappedCells)} mapped cells · {formatter.format(result.data.missingCells)} masked cells · {formatter.format(result.data.mappedAreaKm2)} km² of mapped cells</p>
      {result.data.extendsBeyondGrid && <p>The footprint extends beyond the available raster. Results cover the available mapped cells for {result.data.dataset.geography}.</p>}
      {result.data.missingCells > 0 && <p>The source masks areas classified as unsettled. Masked areas are excluded from this result.</p>}
      <p>Cell centers determine inclusion. Large cells and the distribution of people near a boundary can affect the estimate. The 2020 modeled population describes a historical reference.</p>
      <p>{result.data.dataset.normalization}</p>
      <button onClick={download}>Download exposure report</button>
      <p><a href={safeSourceUrl(result.data.dataset.productUrl)}>{result.data.dataset.source}</a> · <a href={safeSourceUrl(result.data.dataset.licenseUrl)}>CC BY 4.0</a></p>
    </section>}
  </main>;
}
