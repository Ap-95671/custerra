'use client';

import { useState } from 'react';
import { z } from 'zod';
import { api } from '../../lib/api/journeyApi';
import { useLocale } from '../../lib/i18n/locale';
import { safeSourceUrl } from '../../types/hazard';
import { polygonSchema } from '../../types/historicalEvidence';

const reportSchema = z.object({
  classification: z.literal('POTENTIAL_GEOGRAPHIC_EXPOSURE'),
  coverage: z.literal('PARTIAL_INVENTORY'),
  assessedAt: z.string(),
  dataset: z.object({ publisher: z.string(), snapshotDate: z.string(), sourceUrl: z.string(), licenseUrl: z.string(),
    version: z.string(), sourceSha256: z.string() }),
  matchedRecords: z.number().int(),
  examplesLimited: z.boolean(),
  airports: z.array(z.object({ id: z.string(), country: z.string(), name: z.string(), size: z.string(),
    latitude: z.number(), longitude: z.number() })),
});

type Query = { footprint: z.infer<typeof polygonSchema>; scene?: never } | { scene: number; footprint?: never };

export default function AirportExposure(query: Query) {
  const { t, locale } = useLocale();
  const [result, setResult] = useState<z.infer<typeof reportSchema>>();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const number = new Intl.NumberFormat(locale);

  async function assess() {
    setBusy(true);
    setFailed(false);
    try {
      setResult(query.scene === undefined
        ? await api('intelligence/exposure/infrastructure/airports', reportSchema, 'POST', query.footprint)
        : await api(`intelligence/historical-floods/${query.scene}/infrastructure`, reportSchema));
    } catch { setFailed(true); }
    finally { setBusy(false); }
  }

  function download() {
    if (!result) return;
    const url = URL.createObjectURL(new Blob([JSON.stringify({ ...result, ...query }, null, 2)], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'custerra-airport-exposure.json';
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return <section>
    <h3>{t('Potential airport exposure')}</h3>
    <p>{t('The inventory counts mapped airport points in the footprint. Airport operations and physical damage require separate evidence.')}</p>
    <button onClick={() => void assess()} disabled={busy}>{t('Check airport inventory')}</button>
    {failed && <p role="alert">{t('The airport inventory could not be checked.')}</p>}
    {result && <>
      <p><strong>{number.format(result.matchedRecords)}</strong> {t('mapped airports in the footprint')}</p>
      {result.examplesLimited && <p>{t('The export contains a limited list of matching records.')}</p>}
      <p><a href={safeSourceUrl(result.dataset.sourceUrl)}>{result.dataset.publisher}</a> · {result.dataset.snapshotDate}</p>
      {result.airports.length > 0 && <ul>{result.airports.slice(0, 20).map(airport => <li key={airport.id}>{airport.name} · {airport.id}</li>)}</ul>}
      <button onClick={download}>{t('Download airport exposure report')}</button>
    </>}
  </section>;
}
