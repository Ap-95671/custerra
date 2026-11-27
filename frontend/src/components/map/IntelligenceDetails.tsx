'use client';
import { informationLabel } from '../../lib/maps/hazardLayers';
import CascadePanel from './CascadePanel';
import FacilityExposurePanel from './FacilityExposurePanel';
import { displayLabel, reportedLabel } from '../../lib/utils/displayLabels';
import { useState } from 'react';
import type { IntelligenceItem } from '../../types/intelligence';
import { safeSourceUrl } from '../../types/hazard';
import { formatTimestamp as time } from '../../lib/utils/dateUtils';
import { api } from '../../lib/api/journeyApi';
import { z } from 'zod';
export default function IntelligenceDetails({item}:{item:IntelligenceItem}) {
  const e=item.event;const [explanation,setExplanation]=useState<{text:string;sources:{id:string;url:string}[]}|null>(null);const [error,setError]=useState('');const [busy,setBusy]=useState(false);
  return <section className="selected-evidence"><span className="tag">{informationLabel(e.informationType)}</span><h2>{e.title}</h2><p>{e.authority} · {displayLabel(e.hazardType)}</p><dl className="inspection-data">{[['Report status',reportedLabel(item.state) ?? 'Not determined'],...(e.source !== 'EONET' ? [
    ['Source severity',reportedLabel(e.severity) ?? 'Not specified by source'],
    ['Urgency',reportedLabel(e.urgency) ?? 'Not specified by source'],
    ['Certainty',reportedLabel(e.certainty) ?? 'Not specified by source'],
  ] : []),['Issued / observed',time(e.issuedAt)],['Effective',e.effectiveAt?time(e.effectiveAt):'Not supplied'],['Expires / closed',e.expiresAt?time(e.expiresAt):'Not supplied'],['Source updated',time(e.updatedAt)],['Retrieved',time(e.retrievedAt)],['Area',e.areaDescription],['Geometry',e.geometry?.type ?? 'No source geometry'],['Language',e.language]].map(([key,value])=><div key={key}><dt>{key}</dt><dd>{value}</dd></div>)}</dl><details><summary>Source description and instructions</summary><p className="source-verbatim" lang={e.language === "Not supplied" ? undefined : e.language || undefined}>{e.description || 'Not supplied.'}</p>{e.attributes.instruction && <><h3>Source instructions</h3><p className="source-verbatim" lang={e.language || undefined}>{e.attributes.instruction}</p></>}</details><a className="text-link" href={safeSourceUrl(e.sourceUrl)} target="_blank" rel="noreferrer">Original source</a><button disabled={busy} onClick={async()=>{setBusy(true);setError('');try{const result=await api('intelligence/explain',z.object({text:z.string(),mode:z.string(),sources:z.array(z.object({id:z.string(),url:z.string()})).default([])}),'POST',{source:e.source,id:e.id});setExplanation(result);}catch(error){setError(error instanceof Error?error.message:'Explanation unavailable.');}finally{setBusy(false);}}}>Explain this evidence</button>{explanation && <div className="notice"><p>{explanation.text
        .replace(/source classification: UNKNOWN\./i, 'source classification not specified.')
        .replace('Overall risk is UNKNOWN.', 'This report does not establish overall travel safety.')}</p><p>Custerra summary of the source report.</p>
      {explanation.sources.length > 0 && <ul>{explanation.sources.map(source => <li key={source.url}><a href={safeSourceUrl(source.url)} target="_blank" rel="noreferrer">{source.id} (summary source)</a></li>)}</ul>}
    </div>}{error && <p role="alert">{error}</p>}<p className="scope-note">{e.source==='EONET'?'NASA EONET map boundaries are approximate.':item.spatial?.method==='NWS_PUBLISHED_ZONE_BOUNDARY'?'Matched using a published NWS warning zone. This zone describes where the notice applies.':'The issuing authority sets the alert classification.'} Map overlap alone cannot establish an impact. Follow instructions from local authorities.</p>{e.track.length>1 && <p>{e.track.length} source positions, {time(e.track[0].at)} to {time(e.track[e.track.length-1].at)}. The dashed line connects reported positions. It is historical context and has no forecast or affected-area meaning.</p>}{e.sourceLinks.map((source,index)=><p key={`${source.id}-${index}`}><a href={safeSourceUrl(source.url)} target="_blank" rel="noreferrer">{source.id} source record</a></p>)}<CascadePanel item={item}/>{e.source === 'NWS' && item.state === 'CURRENT' && (e.geometry?.type === 'Polygon' || e.geometry?.type === 'MultiPolygon')
      && <FacilityExposurePanel key={e.id + e.updatedAt} alertId={e.id}/>}</section>;
}
