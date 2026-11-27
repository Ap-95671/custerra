import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: 'Custerra',
    short_name: 'Custerra',
    description: 'Explore reported natural hazards, check routes and keep emergency guidance available offline.',
    lang: 'en',
    start_url: '/map',
    scope: '/',
    display: 'standalone',
    theme_color: '#172f41',
    background_color: '#172f41',
    icons: [
      { src: '/brand/app-icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/brand/app-icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
    ],
    shortcuts: [
      { name: 'Emergency help', url: '/safety' },
      { name: 'Offline copies', url: '/offline.html' },
    ],
  };
}
