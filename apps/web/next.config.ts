import type { NextConfig } from "next";

// Next.js does not read the repo-root .env, so locally this is unset and the
// default applies. On Railway it is the API's private address.
const apiInternalUrl = (process.env.API_INTERNAL_URL || "http://localhost:3001").replace(/\/+$/, "");

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  transpilePackages: ["@stridecheck/shared"],
  // Same-origin by design: the browser calls /api/... on the web app, which
  // forwards to the API. No CORS in production.
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${apiInternalUrl}/api/:path*` }];
  },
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
