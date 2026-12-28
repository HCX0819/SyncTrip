import type { NextConfig } from "next";
import withPWA from "@ducanh2912/next-pwa";
import { withSentryConfig } from "@sentry/nextjs/config";

const nextConfig: NextConfig = {
  turbopack: {},
  webpack(config, { dev }) {
    // Reusing a persisted production cache can break service worker generation.
    if (!dev) config.cache = { type: "memory" };
    return config;
  },
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "**.supabase.co" },
      { protocol: "https", hostname: "images.unsplash.com" },
      { protocol: "https", hostname: "**.cdninstagram.com" },
    ],
  },
};

export default withSentryConfig(
  withPWA({
    dest: "public",
    publicExcludes: ["!noprecache/**/*","!ocr/**/*"],
    disable: process.env.NODE_ENV === "development",
    register: true,
    workboxOptions: { importScripts: ["/alerts.js"] },
    fallbacks: { document: "/~offline" },
  })(nextConfig),
  {
    org: process.env.SENTRY_ORG,
    project: process.env.SENTRY_PROJECT,
    authToken: process.env.SENTRY_AUTH_TOKEN,
    silent: !process.env.CI,
    // Only upload source maps when a token is available (e.g. Vercel production builds).
    sourcemaps: {
      disable: !process.env.SENTRY_AUTH_TOKEN,
    },
    widenClientFileUpload: true,
  }
);
