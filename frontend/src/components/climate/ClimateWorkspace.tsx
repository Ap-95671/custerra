'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { z } from 'zod';
import { api } from '../../lib/api/journeyApi';
import { formatTimestamp } from '../../lib/utils/dateUtils';

const climateSchema = z.object({
  referenceStart: z.literal('1991-01-01'),
  referenceEnd: z.literal('2020-12-31'),
  years: z.array(z.object({ year: z.number().int().min(1991).max(2020), meanTemperatureC: z.number().nullable(), precipitationMm: z.number().nonnegative().nullable() })).length(30),
  monthlyNormals: z.array(z.object({ month: z.number().int().min(1).max(12), normalTemperatureC: z.number().nullable(), normalPrecipitationMm: z.number().nonnegative().nullable() })).length(12),
  temperatureChangePerDecadeC: z.number().nullable(),
  precipitationChangePerDecadeMm: z.number().nullable(),
  missingTemperatureDays: z.number().int().nonnegative(),
  missingPrecipitationDays: z.number().int().nonnegative(),
  gridLatitude: z.number().min(-90).max(90),
  gridLongitude: z.number().min(-180).max(180),
  resolutionDegrees: z.literal(0.25),
  retrievedAt: z.string().datetime({ offset: true }),
  source: z.string(),
  sourceUrl: z.literal('https://open-meteo.com/en/docs/historical-weather-api'),
}).superRefine((value, context) => {
  if (value.years.some((row, index) => row.year !== 1991 + index) || value.monthlyNormals.some((row, index) => row.month !== index + 1)) {
    context.addIssue({ code: 'custom', message: 'Climate data contains duplicate or unordered periods' });
  }
});

type Profile = z.infer<typeof climateSchema>;
const months = new Intl.DateTimeFormat('en', { month: 'long', timeZone: 'UTC' });
const number = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 });
const signed = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1, signDisplay: 'exceptZero' });
const formatted = (value: number | null, unit: string, trend = false) => value === null ? 'Unavailable' : `${(trend ? signed : number).format(value)} ${unit}`;

function ClimateResults({ profile }: { profile: Profile }) {
  return <section className="feature-card" aria-labelledby="climate-baseline">
    <h2 id="climate-baseline">1991–2020 climate profile</h2>
    <p>ERA5 grid center {profile.gridLatitude.toFixed(2)}°, {profile.gridLongitude.toFixed(2)}° · {profile.resolutionDegrees}° grid · retrieved {formatTimestamp(profile.retrievedAt)}</p>
    <p><a href={profile.sourceUrl}>{profile.source}</a> · <a href="https://creativecommons.org/licenses/by/4.0/">Data licence</a></p>
    {(profile.missingTemperatureDays > 0 || profile.missingPrecipitationDays > 0) && <p role="status">Some source values were missing. Affected years, monthly normals, and fitted changes are withheld.</p>}
    <h3>Monthly normals</h3>
    <p>Each month averages the 30 matching calendar months. Precipitation is the average monthly total, including rain and snow water equivalent.</p>
    <div role="region" aria-label="Monthly climate normals table">
      <table className="data-table" style={{ minWidth: 0 }}><thead><tr><th scope="col">Month</th><th scope="col">Mean temperature</th><th scope="col">Total precipitation</th></tr></thead>
        <tbody>{profile.monthlyNormals.map(month => <tr key={month.month}>
          <th scope="row">{months.format(new Date(Date.UTC(2000, month.month - 1, 1)))}</th>
          <td>{formatted(month.normalTemperatureC, '°C')}</td><td>{formatted(month.normalPrecipitationMm, 'mm')}</td>
        </tr>)}</tbody>
      </table>
    </div>
    <details>
      <summary>Annual readings and fitted changes</summary>
      <p>Over this historical period, fitted temperature change was {formatted(profile.temperatureChangePerDecadeC, '°C per decade', true)} and fitted annual precipitation change was {formatted(profile.precipitationChangePerDecadeMm, 'mm per decade', true)}. These linear fits describe the selected grid record and do not indicate statistical significance or future conditions.</p>
      <div role="region" aria-label="Annual climate profile table">
        <table className="data-table" style={{ minWidth: 0 }}><thead><tr><th scope="col">Year</th><th scope="col">Mean temperature</th><th scope="col">Total precipitation</th></tr></thead>
          <tbody>{profile.years.map(year => <tr key={year.year}>
            <th scope="row">{year.year}</th><td>{formatted(year.meanTemperatureC, '°C')}</td><td>{formatted(year.precipitationMm, 'mm')}</td>
          </tr>)}</tbody>
        </table>
      </div>
    </details>
  </section>;
}

export default function ClimateWorkspace() {
  const inFlight = useRef<AbortController | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => () => inFlight.current?.abort(), []);

  async function load(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current !== null) return;
    const values = new FormData(event.currentTarget);
    const coordinates = new URLSearchParams({ latitude: String(values.get('latitude')), longitude: String(values.get('longitude')) });
    const controller = new AbortController();
    inFlight.current = controller;
    setPending(true);
    setError('');
    setProfile(null);
    try {
      setProfile(await api(`intelligence/climate?${coordinates}`, climateSchema, 'GET', undefined, controller.signal));
    } catch {
      if (!controller.signal.aborted) setError('The climate archive is unavailable or at its request limit. Check archive access or try again later.');
    } finally {
      inFlight.current = null;
      if (!controller.signal.aborted) setPending(false);
    }
  }

  return <main className="feature-page">
    <div className="page-heading"><h1>Climate profile</h1><Link className="button" href="/insights">Hazard insights</Link></div>
    <p>Explore the seasonal cycle and annual temperature and precipitation from the 1991–2020 ERA5 reanalysis. These are historical grid estimates.</p>
    <form className="feature-card" onSubmit={load}>
      <fieldset disabled={pending}><legend>Choose a location</legend><div className="feature-fields">
        <label>Latitude<input type="number" name="latitude" min="-90" max="90" step="any" required/></label>
        <label>Longitude<input type="number" name="longitude" min="-180" max="180" step="any" required/></label>
      </div><button className="primary">Load climate profile</button></fieldset>
      <p>The archive receives approximate coordinates only after you submit. Free archive access is limited to eligible noncommercial installations. <a href="https://open-meteo.com/en/terms">Service terms</a></p>
    </form>
    {pending && <p role="status">Retrieving the climate profile…</p>}
    {error && <p className="error" role="alert">{error}</p>}
    {profile && <ClimateResults profile={profile}/>}
  </main>;
}
