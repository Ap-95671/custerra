import type { Metadata } from 'next';
import HistoricalFloodWorkspace from '../../../components/history/HistoricalFloodWorkspace';

export const metadata: Metadata = { title: 'Historical flood footprints | Custerra' };
export default function HistoricalFloodPage() {
  return <HistoricalFloodWorkspace />;
}
