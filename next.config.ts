import type { NextConfig } from "next";
import { apkRedirects } from "./src/lib/apk-downloads";
import { lexoraLegalRedirects } from "./src/lib/lexora-legal";

// Baseline headers. No X-Frame-Options/frame-ancestors yet: salon pages may be embedded
// on salon websites; decide before adding.
const securityHeaders = [
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
]

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'ecszrloosntejjawlalv.supabase.co',
        pathname: '/storage/v1/**',
      },
    ],
  },
  // APKs live in GitHub Releases (src/lib/apk-downloads.ts), not in public/downloads.
  // Lexora Terms/Privacy moved to hrekov.dev (src/lib/lexora-legal.ts).
  async redirects() {
    return [...apkRedirects(), ...lexoraLegalRedirects()]
  },
  async headers() {
    return [{ source: '/:path*', headers: securityHeaders }]
  },
};

export default nextConfig;
