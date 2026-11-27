import type { Metadata } from 'next';
import CommunityWorkspace from '../../components/community/CommunityWorkspace';

export const metadata: Metadata = { title: 'Community observations | Custerra' };
export default function CommunityPage() { return <CommunityWorkspace />; }
