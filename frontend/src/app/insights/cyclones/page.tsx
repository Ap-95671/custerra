import type { Metadata } from 'next';
import CycloneWorkspace from '../../../components/intelligence/CycloneWorkspace';

export const metadata: Metadata = { title: 'Cyclone advisories | Custerra' };
export default function CyclonePage() {
  return <CycloneWorkspace />;
}
