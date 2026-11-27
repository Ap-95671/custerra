import { SessionProvider } from '../components/auth/SessionProvider';
import ProductFrame from '../components/layout/ProductFrame';
import { LocationProvider } from '../hooks/useLocationAssessment';
import type { Metadata, Viewport } from 'next';
import 'leaflet/dist/leaflet.css';
import './globals.css';
export const metadata: Metadata = {
  title: 'Custerra — Hazard intelligence',
  description: 'Explore reported natural hazards near a place or along a drive, and check for changes on saved journeys.',
  icons: { icon: '/brand/custerra-logo.jpg', apple: { url: '/brand/apple-touch-icon.png', sizes: '180x180', type: 'image/png' } },
  appleWebApp: { capable: true, title: 'Custerra' },
};
export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover' };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>
    {process.env.NEXT_PUBLIC_DEMO_MODE === 'true' && <aside aria-label="Demo limitations" style={{padding:'0.75rem 1rem',background:'#fff7dc',color:'#5c3b00',textAlign:'center',lineHeight:1.5}}>
      Temporary demo. The app may be unavailable between visits and saved data may expire. Scheduled checks and outbound notifications are off.
    </aside>}
    <SessionProvider><LocationProvider><ProductFrame>{children}</ProductFrame></LocationProvider></SessionProvider></body></html>;
}
