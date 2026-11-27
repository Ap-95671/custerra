import type { WildfireMapReport } from '../../types/wildfire';

const reasons: Record<string, string> = {
  INVALID_WILDFIRE_RECORD: 'Missing wildfire record fields', DUPLICATE_ID: 'Duplicate source IDs',
  NO_POLYGON: 'Missing polygon geometry', COMPONENT_LIMIT: 'Too many polygon components',
  COORDINATE_OR_RING_LIMIT: 'Unsupported coordinates or ring structure',
  UNSUPPORTED_COORDINATE_DIMENSION: 'Unsupported coordinate dimensions',
  SELF_INTERSECTION: 'Self-intersecting boundaries', NESTED_SHELLS: 'Nested outer rings',
  INVALID_HOLE: 'Invalid interior rings', DISCONNECTED_INTERIOR: 'Disconnected interior',
  INVALID_TOPOLOGY: 'Invalid topology', EMPTY_GEOMETRY: 'Empty geometry',
  COLLAPSED_COMPONENT: 'Collapsed rings or components',
};

export default function WildfireCoverageDetails({ report }: { report: Pick<WildfireMapReport, 'diagnostics' | 'sourceIssue' | 'rejected'> }) {
  if (!report.diagnostics) {
    return report.sourceIssue === 'UNSUPPORTED_CRS' ? <p>The source returned an unsupported coordinate system.</p> : null;
  }
  const { rowsExamined, repaired, finerSourceRows = 0, rejectionReasons } = report.diagnostics;
  return <details><summary>Perimeter validation</summary>
    <p>{rowsExamined} source rows checked · {rowsExamined - report.rejected} usable · {report.rejected} excluded</p>
    {repaired > 0 && <p>{repaired} usable boundaries had zero-area artifacts removed with no material change in planar area.</p>}
    {finerSourceRows > 0 && <p>{finerSourceRows} boundaries were verified against a finer version of the same NIFC record.</p>}
    {report.rejected > 0 && <ul>{Object.entries(rejectionReasons).map(([reason, count]) =>
      <li key={reason}>{reasons[reason] ?? 'Other source geometry issue'} · {count}</li>)}</ul>}
  </details>;
}
