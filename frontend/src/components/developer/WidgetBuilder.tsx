'use client';

import { useState, type FormEvent } from 'react';
import { officialAreas } from '../../lib/api/officialWarningApi';

export default function WidgetBuilder() {
  const [view, setView] = useState('warnings');
  const [configuration, setConfiguration] = useState<{ url: string; width: number; height: number }>();
  const [notice, setNotice] = useState('');

  function preview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const url = new URL('/hazard-widget.html', window.location.origin);
    for (const name of ['view','theme','area','latitude','longitude','radiusKm','hazard']) {
      const value = fields.get(name);
      if (typeof value === 'string' && value !== '') url.searchParams.set(name, value);
    }
    setConfiguration({ url: url.href, width: Number(fields.get('width')), height: Number(fields.get('height')) });
    setNotice('');
  }

  const embed = configuration
    ? `<iframe src="${configuration.url.replaceAll('&','&amp;')}" title="Custerra public hazard evidence" width="${configuration.width}" height="${configuration.height}" loading="lazy" referrerpolicy="no-referrer"></iframe>`
    : '';

  return <main className="feature-page simulation-workspace">
    <div className="page-heading"><h1>Public widgets</h1></div>
    <p>Configure a public source bulletin, earthquake map or regional summary. These embeds use public reports and source attribution.</p>
    <form className="feature-card" onSubmit={preview}>
      <div className="feature-fields">
        <label>View<select name="view" value={view} onChange={event => setView(event.target.value)}>
          <option value="warnings">Official weather warning feed</option>
          <option value="earthquakes">Nearby earthquake reports</option>
          <option value="map">Interactive earthquake map</option>
          <option value="regional">Regional dashboard</option>
        </select></label>
        <label>Theme<select name="theme"><option value="dark">Dark</option><option value="light">Light</option></select></label>
        {(view === 'warnings' || view === 'regional') && <label>Warning area<select name="area" defaultValue="CA">
          {officialAreas.filter(([code]) => code.length === 2).map(([value,label]) => <option value={value} key={value}>{label}</option>)}
        </select></label>}
        {view !== 'warnings' && <>
          <label>Latitude<input name="latitude" type="number" min={-90} max={90} step="any" defaultValue="37.77" required /></label>
          <label>Longitude<input name="longitude" type="number" min={-180} max={180} step="any" defaultValue="-122.42" required /></label>
          <label>Earthquake search radius (km)<input name="radiusKm" type="number" min={1} max={1000} step="any" defaultValue={100} required /></label>
        </>}
        {view === 'regional' && <label>Show<select name="hazard"><option value="all">Warnings and earthquakes</option>
          <option value="warnings">Warnings only</option><option value="earthquakes">Earthquakes only</option></select></label>}
        <label>Embed width (px)<input name="width" type="number" min={260} max={1200} defaultValue={480} required /></label>
        <label>Embed height (px)<input name="height" type="number" min={280} max={1200} defaultValue={560} required /></label>
      </div>
      <button className="primary">Generate preview</button>
    </form>
    {configuration && <section className="feature-card">
      <h2>Preview and embed code</h2>
      <iframe className="widget-preview" src={configuration.url} width={configuration.width} height={configuration.height} title="Public hazard widget preview" referrerPolicy="no-referrer" />
      <label>Embed code<textarea rows={3} readOnly value={embed} /></label>
      <button onClick={async () => {
        try { await navigator.clipboard.writeText(embed); setNotice('Embed code copied.'); }
        catch { setNotice('Select the embed code to copy it.'); }
      }}>Copy embed code</button>
      {notice && <p role="status">{notice}</p>}
    </section>}
  </main>;
}
