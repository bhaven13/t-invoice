import withPWA from "@ducanh2912/next-pwa";
import type { NextConfig } from "next";

/**
 * Private app: keep it out of search engines and other sites entirely
 * (except a NEXT_PUBLIC_DEMO_MODE=1 demo, which may be indexed).
 * X-Robots-Tag covers every response (pages, images, files), not just HTML.
 */
const DEMO = process.env.NEXT_PUBLIC_DEMO_MODE === "1";

const PRIVATE_HEADERS = [
  // A real install holds private business data: never indexed. A demo may be.
  ...(DEMO ? [] : [{ key: "X-Robots-Tag", value: "noindex, nofollow, noarchive, nosnippet, noimageindex, notranslate" }]),
  { key: "Referrer-Policy", value: "no-referrer" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
];

const config: NextConfig = {
  poweredByHeader: false,
  async headers() {
    return [{ source: "/:path*", headers: PRIVATE_HEADERS }];
  },
};

const withPWAConfig = withPWA({
  dest: "public",
  disable: process.env.NODE_ENV === "development",
  register: true,
  scope: "/",
  sw: "sw.js",
  cacheOnFrontEndNav: true,
  // Never reload on reconnect — it would wipe a half-filled form.
  reloadOnOnline: false,
  // Serve the branded /offline screen when a navigation fails with no cache.
  fallbacks: { document: "/offline" },
  workboxOptions: {
    disableDevLogs: true,
    // Financial data must never be served stale silently → network-first.
    runtimeCaching: [
      {
        urlPattern: /^https:\/\/.*\.supabase\.co\/.*/i,
        handler: "NetworkFirst",
        options: {
          cacheName: "supabase",
          networkTimeoutSeconds: 10,
          expiration: { maxEntries: 60, maxAgeSeconds: 60 * 60 },
        },
      },
    ],
  },
});

export default withPWAConfig(config);
