import type { Metadata } from 'next';
import WidgetBuilder from '../../../components/developer/WidgetBuilder';

export const metadata: Metadata = { title: 'Public widgets | Custerra' };
export default function WidgetsPage() { return <WidgetBuilder />; }
