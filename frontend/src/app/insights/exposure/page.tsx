import type { Metadata } from 'next';
import PopulationWorkspace from '../../../components/map/PopulationWorkspace';

export const metadata: Metadata = { title: 'Population exposure | Custerra' };
export default function ExposurePage() { return <PopulationWorkspace />; }
