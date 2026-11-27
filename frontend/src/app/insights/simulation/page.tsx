import type { Metadata } from 'next';
import FloodLab from '../../../components/simulation/FloodLab';

export const metadata: Metadata = { title: 'Disaster simulation laboratory | Custerra' };
export default function SimulationPage() { return <FloodLab />; }
