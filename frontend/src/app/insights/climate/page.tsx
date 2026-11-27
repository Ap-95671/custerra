import type { Metadata } from 'next';
import ClimateWorkspace from '../../../components/climate/ClimateWorkspace';

export const metadata: Metadata = { title: 'Climate profile | Custerra' };

export default function ClimatePage() {
  return <ClimateWorkspace />;
}
