import type { Metadata } from 'next';
import OrganizationWorkspace from '../../components/organization/OrganizationWorkspace';

export const metadata: Metadata = { title: 'Organizations | Custerra' };
export default function OrganizationsPage() { return <OrganizationWorkspace />; }
