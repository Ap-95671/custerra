'use client';

import dynamic from 'next/dynamic';
import { useEffect, useMemo, useState } from 'react';
import { formatTimestamp } from '../../lib/utils/dateUtils';
import { safeSourceUrl } from '../../types/hazard';
import type { History } from '../../types/history';
import HistoryCharts from './HistoryCharts';

const HistoryMap = dynamic(() => import('./HistoryMap'), {
  ssr: false,
  loading: () => <div className="map-loading" role="status"><span>Loading the historical map…</span></div>,
});

const pageSize = 50;
const identity = (event: History['events'][number]) => event.source + ':' + event.externalId;

export default function HistoricalResult({ data }: { data: History }) {
  const events = useMemo(() => [...data.events].sort((first, second) =>
    Date.parse(first.startedAt) - Date.parse(second.startedAt) || identity(first).localeCompare(identity(second))), [data.events]);
  const [mapOpen, setMapOpen] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [position, setPosition] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [page, setPage] = useState(0);
  const visibleCount = position ?? events.length;
  const hasMap = events.length > 0 && Math.abs(data.query.latitude) <= 85;
  const selectedIndex = events.findIndex(event => identity(event) === selected);
  const selectedEvent = selectedIndex >= 0 && selectedIndex < visibleCount ? events[selectedIndex] : undefined;
  const lastPage = Math.max(0, Math.ceil(visibleCount / pageSize) - 1);
  const currentPage = Math.min(page, lastPage);
  const end = position === events.length;

  useEffect(() => {
    if (!playing || position === null || end) return;
    const timer = setTimeout(() => setPosition(position + 1), 1000 / speed);
    return () => clearTimeout(timer);
  }, [playing, position, speed, end]);

  function seek(value: number) {
    setPlaying(false);
    setPosition(value);
    setPage(Math.floor((value - 1) / pageSize));
  }

  function togglePlayback() {
    if (playing && !end) {
      setPlaying(false);
      return;
    }
    if (position === null || end) {
      setPosition(1);
      setPage(0);
      setSelected(null);
    }
    setPlaying(true);
  }

  return <section className="feature-card" aria-label="Historical result">
    <h2>{data.truncated ? 'At least ' : ''}{data.eventCount} matching earthquakes</h2>
    <p>Observed annual frequency <strong>{data.annualFrequency === null ? 'Unavailable — incomplete catalog response' : data.annualFrequency.toFixed(2) + ' events/year'}</strong></p>
    <p>{formatTimestamp(data.query.from)} to {formatTimestamp(data.query.to)} · {data.query.radiusKm} km · magnitude ≥ {data.query.minMagnitude}</p>
    <p>{data.explanation}</p>
    <p className="timestamp">Snapshot retrieved {formatTimestamp(data.fetchedAt)}</p>
    <a href={safeSourceUrl(data.source.documentationUrl)}>{data.source.attribution}</a>
    <HistoryCharts data={data}/>

    {events.length > 0 && <section className="history-playback" aria-labelledby="history-playback-title">
      <h3 id="history-playback-title">Replay catalog observations</h3>
      <p>Each step reveals one recorded earthquake, in order of observation. Time gaps between records vary.</p>
      <div className="feature-actions">
        <button type="button" onClick={togglePlayback}>{position === null ? 'Start replay' : end ? 'Replay from start' : playing ? 'Pause replay' : 'Resume replay'}</button>
        {position !== null && <button type="button" onClick={() => { setPosition(null); setPlaying(false); setPage(0); }}>Show all observations</button>}
      </div>
      {position !== null && <>
        <div className="history-playback-fields">
          <label>Observation position
            <input type="range" min="1" max={events.length} value={position} disabled={events.length === 1}
              aria-valuetext={position + ' of ' + events.length + ', ' + formatTimestamp(events[position - 1].startedAt)}
              onChange={event => seek(Number(event.target.value))}/>
          </label>
          <label>Playback speed
            <select value={speed} onChange={event => setSpeed(Number(event.target.value))}>
              <option value="0.5">½×</option><option value="1">1×</option><option value="2">2×</option><option value="4">4×</option>
            </select>
          </label>
        </div>
        <p>Observation {position} of {events.length} · {formatTimestamp(events[position - 1].startedAt)}</p>
        <div className="feature-actions">
          <button type="button" disabled={position === 1} onClick={() => seek(position - 1)}>Previous observation</button>
          <button type="button" disabled={end} onClick={() => seek(position + 1)}>Next observation</button>
        </div>
      </>}
    </section>}

    {hasMap && <>
      <button type="button" aria-expanded={mapOpen} aria-controls="historical-map-panel" onClick={() => setMapOpen(!mapOpen)}>{mapOpen ? 'Hide event map' : 'Show event map'}</button>
      <div id="historical-map-panel" hidden={!mapOpen}>
        {mapOpen && <HistoryMap query={data.query} events={events} visibleCount={visibleCount}
          selected={selectedEvent ? selected : null} onSelect={setSelected}/>}
      </div>
    </>}
    {selectedEvent && <p role="status">Selected: {selectedEvent.title} · {formatTimestamp(selectedEvent.startedAt)}{selectedEvent.measurements.magnitude != null && ' · M ' + selectedEvent.measurements.magnitude}</p>}
    <details><summary>Stored event evidence ({visibleCount})</summary>
      <ul>{events.slice(currentPage * pageSize, Math.min(visibleCount, (currentPage + 1) * pageSize)).map(event => {
        const key = identity(event);
        return <li key={key}><a href={safeSourceUrl(event.sourceUrl)}>{event.title}</a> · {formatTimestamp(event.startedAt)}{event.measurements.magnitude != null && ' · M ' + event.measurements.magnitude}
          {mapOpen && Math.abs(event.latitude) <= 85 && <> <button type="button" aria-pressed={selected === key} onClick={() => setSelected(key)}>Locate {event.title} on map</button></>}
        </li>;
      })}</ul>
      {lastPage > 0 && <div className="feature-actions">
        <button type="button" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}>Previous page</button>
        <span>Page {currentPage + 1} of {lastPage + 1}</span>
        <button type="button" disabled={currentPage === lastPage} onClick={() => setPage(currentPage + 1)}>Next page</button>
      </div>}
    </details>
  </section>;
}
