'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { z } from 'zod';
import { useSession } from '../auth/SessionProvider';
import { api } from '../../lib/api/journeyApi';
import { getNearby } from '../../lib/api/apiClient';
import { getOfficialBulletin, officialAreas } from '../../lib/api/officialWarningApi';
import { formatTimestamp } from '../../lib/utils/dateUtils';
import { querySchema, safeSourceUrl } from '../../types/hazard';
import { climateSchema } from '../../types/climate';
import { floodSceneSchema } from '../../types/historicalEvidence';
import { archiveSchema } from '../../types/history';
import { savedAreasSchema } from '../../types/intelligence';
import { journeySchema, type Journey } from '../../types/journey';
import { climateBriefing, historyBriefing, interpretQuestion, knowledgeBriefing, nearbyBriefing, travelBriefing, warningBriefing,
  warningInstructionVisible, type Briefing, type Citation, type Intent } from '../../lib/briefing';

const examples = ['Show current hazards', 'Find official flood alerts', 'Look up historical cyclones', 'Show historical flood footprints', 'Show current cyclone advisories',
  'Review my saved journey', 'How should I prepare for a wildfire?', 'Show satellite observations', 'Show a climate profile', 'Explain population exposure', 'How does flood simulation work?', 'Can you predict earthquakes?'];

const cycloneEvidence = z.object({
  status: z.string(), sourceUrl: z.string(), retrievedAt: z.string().nullable(),
  storms: z.array(z.object({ name: z.string(), basin: z.string(), freshness: z.string(),
    products: z.array(z.object({ kind: z.string(), issuedAt: z.string(), sourceUrl: z.string() })) })),
});

function Source({ source }: { source: Citation }) {
  const href = source.url === '/map' ? source.url : safeSourceUrl(source.url);
  return <>
    {href ? <a href={href}>{source.name}</a> : source.name}
    {source.at && <> · {source.timeLabel ?? 'Source time'} <time dateTime={source.at}>
      {source.at.length === 10 ? source.at : formatTimestamp(source.at)}
    </time></>}
  </>;
}

function Answer({ answer }: { answer: Briefing }) {
  const [now, setNow] = useState(Date.now);
  const hasInstructions = answer.records?.some(record => record.instruction && record.expiresAt);
  useEffect(() => {
    if (!hasInstructions) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [hasInstructions]);

  return <section className="feature-card" aria-label="Intelligence answer">
    <h2>{answer.title}</h2>
    <p>{answer.summary}</p>
    {answer.checkedAt && <p className="timestamp">Evidence retrieved <time dateTime={answer.checkedAt}>{formatTimestamp(answer.checkedAt)}</time></p>}
    {answer.coverage?.length ? <ul aria-label="Source coverage">{answer.coverage.map(line => <li key={line}>{line}</li>)}</ul> : null}
    {answer.records?.length ? <>
      <h3>Source records</h3>
      {answer.records.map((record, index) => <details key={record.source.url + ':' + record.source.at + ':' + index}>
        <summary>{record.title}</summary>
        {record.detail && <p>{record.detail}</p>}
        <p><Source source={record.source}/></p>
        {record.expiresAt && <p>Source expiry <time dateTime={record.expiresAt}>{formatTimestamp(record.expiresAt)}</time></p>}
        {record.instruction && record.expiresAt && (warningInstructionVisible(record.expiresAt, answer.checkedAt, now)
          ? <p className="emergency-instruction" lang={record.language || undefined}>{record.instruction}</p>
          : <p>Check the issuing agency for current instructions.</p>)}
      </details>)}
    </> : null}
    {answer.citations.length > 0 && <ul aria-label="References">{answer.citations.map((source, index) =>
      <li key={source.url + ':' + index}><Source source={source}/></li>)}</ul>}
    {answer.next && <Link className="text-link" href={answer.next.to}>{answer.next.label}</Link>}
  </section>;
}

function JourneyChoice({ journeys, choice, setChoice }: { journeys: Journey[]; choice: string; setChoice: (value: string) => void }) {
  return journeys.length ? <label>Saved journey<select name="journey" required value={choice} onChange={event => setChoice(event.target.value)}>
    <option value="">Choose a journey</option>{journeys.map(journey => <option value={journey.id} key={journey.id}>{journey.name}</option>)}
  </select></label> : <p>Save a journey before asking for its assessment. <Link href="/journeys">Open saved journeys</Link></p>;
}

function Retrieve({ intent, today, onAnswer }: { intent: Intent; today: string; onAnswer: (answer: Briefing | null) => void }) {
  const { user, loading: sessionLoading } = useSession();
  const owner = user?.id;
  const [journeyList, setJourneyList] = useState<{ owner: string; items: Journey[] } | null>(null);
  const [listError, setListError] = useState<string | null>(null);
  const [choice, setChoice] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const pending = useRef<AbortController | null>(null);
  const travel = intent.topic === 'travel';
  const archive = intent.topic === 'history';
  const official = intent.topic === 'official';
  const satellite = intent.topic === 'satellite';
  const climate = intent.topic === 'climate';
  const publicArchive = intent.topic === 'flood_archive' || intent.topic === 'cyclone_advisories';

  useEffect(() => () => pending.current?.abort(), []);
  useEffect(() => {
    if (!travel || !owner) return;
    const controller = new AbortController();
    api('journeys', z.array(journeySchema), 'GET', undefined, controller.signal).then(items => {
      if (!controller.signal.aborted) setJourneyList({ owner, items });
    }).catch(() => {
      if (!controller.signal.aborted) setListError(owner);
    });
    return () => controller.abort();
  }, [travel, owner]);

  const ownedJourneys = journeyList && journeyList.owner === owner ? journeyList.items : undefined;
  if ((travel || archive) && sessionLoading) return <p role="status">Checking account access…</p>;
  if ((travel || archive) && !owner) return <section className="feature-card">
    <p>Sign in to review {travel ? 'a saved journey' : 'historical reports'}.</p><Link href="/login">Sign in</Link>
  </section>;

  async function retrieve(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current) return;
    const values = new FormData(event.currentTarget);
    const controller = new AbortController();
    pending.current = controller;
    setBusy(true); setError(''); onAnswer(null);
    try {
      let answer: Briefing;
      if (travel) {
        const selected = ownedJourneys?.find(journey => journey.id === choice);
        if (!selected || !owner) throw new Error('Choose a saved journey.');
        const areas = await api('journeys/' + selected.id + '/areas', savedAreasSchema, 'GET', undefined, controller.signal);
        answer = travelBriefing(selected, areas, owner);
      } else if (archive) {
        const from = String(values.get('from'));
        const through = String(values.get('through'));
        if (from > through || Date.parse(through) - Date.parse(from) >= 90 * 86400000)
          throw new Error('Choose an inclusive range of up to 90 UTC days.');
        const report = await api('history/events?' + new URLSearchParams({ from, through }), archiveSchema, 'GET', undefined, controller.signal);
        answer = historyBriefing(report, intent);
      } else if (official) {
        const area = String(values.get('area'));
        const result = await getOfficialBulletin(area, controller.signal);
        answer = warningBriefing(result, area, Date.now(), intent.hazard, intent.hazards);
      } else if (intent.topic === 'flood_archive') {
        const scenes = await api('intelligence/historical-floods', z.array(floodSceneSchema), 'GET', undefined, controller.signal);
        answer = {
          title: 'Published historical flood footprints',
          summary: scenes.length ? 'Copernicus published these mapped flood delineations for specific satellite acquisitions.' : 'No archived flood scenes are installed.',
          citations: [],
          records: scenes.map(scene => ({ title: `${scene.area} · ${scene.sensor}`,
            detail: `Version ${scene.version} · ${scene.qualityMaskAvailable ? 'Quality mask available' : 'Quality mask unavailable'}`,
            source: { name: scene.attribution, url: scene.sourceUrl, at: scene.acquiredAt, timeLabel: 'Acquired' } })),
          next: { label: 'Compare the archived flood footprints', to: '/history/floods' },
        };
      } else if (intent.topic === 'cyclone_advisories') {
        const snapshot = await api('intelligence/cyclones/active', cycloneEvidence, 'GET', undefined, controller.signal);
        answer = {
          title: 'Current NOAA cyclone catalogue',
          summary: snapshot.status === 'NO_ACTIVE_STORMS_LISTED' ? 'NOAA listed no active storms at the time of retrieval.'
            : snapshot.status === 'SOURCE_SNAPSHOT' ? 'Retrieved the National Hurricane Center catalogue for the Atlantic and the eastern and central Pacific.'
            : 'Current cyclone catalogue evidence is unavailable here.',
          checkedAt: snapshot.retrievedAt ?? undefined,
          citations: [{ name: 'NOAA National Hurricane Center', url: snapshot.sourceUrl }],
          records: snapshot.storms.flatMap(storm => storm.products.filter(product => product.kind === 'publicAdvisory')
            .map(product => ({ title: storm.name + ' · ' + storm.basin, detail: storm.freshness === 'STALE' ? 'The source record is stale.' : undefined,
              source: { name: 'Official NOAA advisory', url: product.sourceUrl, at: product.issuedAt, timeLabel: 'Issued' } }))),
          next: { label: 'Open cyclone advisories and maps', to: '/insights/cyclones' },
        };
      } else if (climate) {
        const coordinates = new URLSearchParams({ latitude: String(values.get('latitude')), longitude: String(values.get('longitude')) });
        const profile = await api('intelligence/climate?' + coordinates, climateSchema, 'GET', undefined, controller.signal);
        answer = climateBriefing(profile);
      } else {
        const query = querySchema.safeParse({ latitude: Number(values.get('latitude')), longitude: Number(values.get('longitude')),
          radiusKm: Number(values.get('radius')), days: satellite ? 3 : 7 });
        if (!query.success) throw new Error('Check the coordinates and search radius.');
        answer = nearbyBriefing(await getNearby(query.data, controller.signal), intent);
      }
      if (!controller.signal.aborted) onAnswer(answer);
    } catch (failure) {
      if (!controller.signal.aborted) setError(climate ? 'A licensed climate archive could not return a complete profile for this request.' : failure instanceof z.ZodError ? 'The source returned an unexpected response.'
        : failure instanceof Error ? failure.message : 'Evidence could not be retrieved.');
    } finally {
      pending.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  return <form className="feature-card" onSubmit={retrieve}>
    <h2>{travel ? 'Review a saved journey' : archive ? 'Choose historical dates' : official ? 'Choose a warning area'
      : publicArchive ? 'Review published hazard products' : satellite ? 'Look up recent thermal detections' : climate ? 'Choose a climate grid location' : 'Choose a location'}</h2>
    {travel ? ownedJourneys ? <JourneyChoice journeys={ownedJourneys} choice={choice} setChoice={setChoice}/>
      : listError === owner ? <p role="alert">Saved journeys are unavailable. <Link href="/journeys">Open saved journeys</Link></p>
        : <p role="status">Loading saved journeys…</p> : archive ? <>
      <div className="feature-fields">
        <label>From (UTC)<input type="date" name="from" min="2000-01-01" max={today} required/></label>
        <label>Through (UTC)<input type="date" name="through" min="2000-01-01" max={today} required/></label>
      </div><p>Select up to 90 days, including both dates. <Link href="/history">Browse the USGS earthquake catalog</Link> for earthquake-specific evidence.</p>
    </> : official ? <label>Warning area<select name="area" defaultValue="" required>
      <option value="">Choose a U.S. state or territory, or India</option>
      {officialAreas.map(([code, label]) => <option key={code} value={code}>{label}</option>)}
    </select></label> : publicArchive ? null : <>
      <div className="feature-fields">
        <label>Latitude<input name="latitude" type="number" min="-90" max="90" step="any" required/></label>
        <label>Longitude<input name="longitude" type="number" min="-180" max="180" step="any" required/></label>
        {!climate && <label>Radius (km)<input name="radius" type="number" min="1" max="1000" defaultValue="100" required/></label>}
      </div>
      <p>{satellite ? 'Search potential thermal detections from the last three days. ' : climate ? 'Retrieve the 1991–2020 historical ERA5 reference profile.' : 'Search source records from the last seven days. '}
        {satellite && <Link href="/satellite">Compare dated satellite imagery</Link>}
      </p>
    </>}
    {(!travel || (ownedJourneys?.length ?? 0) > 0) && <button className="primary" disabled={busy || (travel && !choice)}>Retrieve evidence</button>}
    {busy && <p role="status">Retrieving evidence…</p>}
    {error && <p role="alert">{error}</p>}
  </form>;
}

export default function AssistantWorkspace({ today }: { today: string }) {
  const { user } = useSession();
  const [question, setQuestion] = useState('');
  const [turn, setTurn] = useState<{ intent: Intent; revision: number } | null>(null);
  const [answer, setAnswer] = useState<Briefing | null>(null);
  const [unrecognized, setUnrecognized] = useState(false);
  const revision = useRef(0);

  function ask(text: string) {
    setQuestion(text);
    const intent = interpretQuestion(text.trim());
    setUnrecognized(intent === null);
    const staticAnswer = intent ? knowledgeBriefing(intent) : null;
    setAnswer(staticAnswer);
    setTurn(intent && !staticAnswer ? { intent, revision: ++revision.current } : null);
  }

  const visibleAnswer = answer && (!answer.ownerId || answer.ownerId === user?.id) ? answer : null;
  return <main className="feature-page assistant-page">
    <div className="page-heading"><h1>Custerra Intelligence</h1><Link className="button" href="/insights">Back to Insights</Link></div>
    <p>Ask about source reports, past events, travel evidence or preparedness. The question stays on this device. Structured search fields go to the evidence service when you retrieve a result.</p>
    <form className="feature-card" onSubmit={event => { event.preventDefault(); ask(question); }}>
      <label>Your question<textarea value={question} onChange={event => setQuestion(event.target.value)} rows={2} maxLength={240} required/></label>
      <button className="primary">Ask</button>
      <details>
        <summary>Example questions</summary>
        <div className="feature-actions">{examples.map(example => <button type="button" key={example} onClick={() => ask(example)}>{example}</button>)}</div>
      </details>
    </form>
    {unrecognized && <p role="status">This question is outside the available evidence topics. Try an example or ask about hazards, alerts, history, travel, preparedness, satellite observations or methodology.</p>}
    {turn && <Retrieve key={turn.revision + ':' + (user?.id ?? 'public')} intent={turn.intent} today={today} onAnswer={setAnswer}/>}
    {visibleAnswer && <Answer key={turn?.revision ?? visibleAnswer.title} answer={visibleAnswer}/>}
  </main>;
}
