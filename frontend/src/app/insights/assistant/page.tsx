import type { Metadata } from 'next';
import AssistantWorkspace from '../../../components/assistant/AssistantWorkspace';

export const metadata: Metadata = { title: 'Custerra Intelligence' };
export const dynamic = 'force-dynamic';

export default function Page() {
  return <AssistantWorkspace today={new Date().toISOString().slice(0, 10)}/>;
}
