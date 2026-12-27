import path from 'node:path';
import type { NextConfig } from 'next';

const API_URL = process.env.API_URL ?? 'http://127.0.0.1:4000';

const nextConfig: NextConfig = {
  turbopack: { root: path.join(__dirname, '..') },
  poweredByHeader: false,
  // Fixed at build time, so the rewrites below and the server-side requests always agree.
  env: { API_URL },
  // The browser only ever talks to this site, so the session cookie stays first-party.
  rewrites: async () => [{ source: '/api/:path*', destination: `${API_URL}/api/:path*` }],
  headers: async () => [
    {
      source: '/((?!api/).*)',
      headers: [
        { key: 'X-Frame-Options', value: 'DENY' },
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'Referrer-Policy', value: 'same-origin' },
      ],
    },
  ],
};

export default nextConfig;
