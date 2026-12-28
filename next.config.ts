import type { NextConfig } from "next";

// Limits where a malicious script could send the OpenRouter key: see docs/adr/0001-browser-talks-directly-to-openrouter.md.
const contentSecurityPolicy = [
  "default-src 'self'",
  "connect-src 'self' https://openrouter.ai",
  // Next.js puts inline scripts in every page. Nonces would need each page rendered per request, and these are static.
  // React needs eval in development only.
  `script-src 'self' 'unsafe-inline'${process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ")

const nextConfig: NextConfig = {
  headers: async () => [
    { source: "/(.*)", headers: [{ key: "Content-Security-Policy", value: contentSecurityPolicy }] },
  ],
  cacheComponents: true,
  partialPrefetching: true,
  reactCompiler: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
