'use client';
import { useLocale } from '../../lib/i18n/locale';

import { useEffect, useState } from 'react';
import { getOfficialBulletin, isFreshBulletin, officialAreas as areas, type Bulletin } from '../../lib/api/officialWarningApi';
import { formatTimestamp } from '../../lib/utils/dateUtils';

export default function OfficialWarnings() {
  const { t } = useLocale();

  const [area, setArea] = useState('CA');
  const name = areas.find(entry => entry[0] === area)?.[1] ?? area;
  const [bulletin, setBulletin] = useState<Bulletin | null>(null);
  const [now, setNow] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!bulletin) return;
    const tick = () => setNow(Date.now());
    const timer = setInterval(tick, 1000);
    window.addEventListener('focus', tick);
    return () => { clearInterval(timer); window.removeEventListener('focus', tick); };
  }, [bulletin]);

  async function load() {
    setBusy(true);
    setBulletin(null);
    setError(false);
    try {
      const result = await getOfficialBulletin(area);
      setNow(Date.now());
      setBulletin(result);
    } catch { setError(true); }
    finally { setBusy(false); }
  }

  const fresh = bulletin !== null && isFreshBulletin(bulletin, area, now);
  const warnings = fresh ? bulletin.warnings.filter(warning => Date.parse(warning.expiresAt) > now) : undefined;

  return <section className="feature-card" aria-labelledby="emergency-warnings">
    <h2 id="emergency-warnings">{t("Official alerts and instructions")}</h2>
    <p>Follow evacuation orders from your local authorities. Choose a U.S. state or territory, or India. Available feeds may omit some active alerts.</p>
    <div className="emergency-actions">
      <label>{t("Warning area")}<select value={area} disabled={busy} onChange={event => { setArea(event.target.value); setBulletin(null); setError(false); }}>
        {areas.map(([code, label]) => <option value={code} key={code}>{label}</option>)}
      </select></label>
      <button type="button" disabled={busy} onClick={load}>{bulletin ? 'Refresh ' : 'Load '}{area === 'INDIA' ? 'India' : name} alerts</button>
    </div>
    {busy && <p role="status">{t("Loading official alerts…")}</p>}
    {(error || bulletin?.coverage === 'UNAVAILABLE') && <p role="status">Alerts for {name} are unavailable here. Check the issuing authority directly.</p>}
    {bulletin?.coverage === 'PARTIAL' && !fresh && <p role="status">This bulletin is out of date. Refresh it or check the issuing authority.</p>}
    {fresh && bulletin.retrievedAt && <p className="timestamp">{t("Source checked")} {formatTimestamp(bulletin.retrievedAt)}.{bulletin.truncated && ' This bulletin covers a limited set of reports.'}</p>}
    {warnings?.length === 0 && <p>No active {area === 'CA' ? 'California ' : ''}alerts in this response. Check local authorities for current conditions.</p>}
    {warnings?.map(warning => <details key={warning.sourceUrl + ':' + warning.issuedAt + ':' + warning.title}>
      <summary>{warning.title}{warning.severity && ' · ' + warning.severity}</summary>
      <p>{warning.area}</p>
      <p>{warning.authority} · Issued {formatTimestamp(warning.issuedAt)} · Expires {formatTimestamp(warning.expiresAt)}</p>
      {warning.instruction && <p className="emergency-instruction" lang={warning.language || undefined}>{warning.instruction}</p>}
      <a href={warning.sourceUrl}>{t("Read the original bulletin")}</a>
    </details>)}
    <ul><li><a href={'https://www.weather.gov/'}>United States · National Weather Service</a></li><li><a href="https://sachet.ndma.gov.in/">India · NDMA SACHET</a></li></ul>
  </section>;
}
