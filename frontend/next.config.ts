import type { NextConfig } from 'next';

const config: NextConfig = {
  output: 'standalone',
  ...(process.env.NEXT_PUBLIC_DEMO_MODE === 'true' ? { cacheMaxMemorySize: 0 } : {}),
  poweredByHeader: false,
  async headers() {
    return [
      { source: '/journey-sw.js', headers: [{ key: 'Cache-Control', value: 'no-cache' }] },
      { source: '/hazard-widget.html', headers: [
        { key: 'Content-Security-Policy', value: "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'self' https:" },
        { key: 'Permissions-Policy', value: 'geolocation=(), camera=(), microphone=()' },
        { key: 'Referrer-Policy', value: 'no-referrer' },
        { key: 'X-Content-Type-Options', value: 'nosniff' },
      ] },
    ];
  },
};
export default config;
