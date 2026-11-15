import path from "node:path";
import type { NextConfig } from "next";

// Next.js does not read the repo-root .env, so locally this is unset and the
// default applies. On Railway it is the API's private address. The rewrite is
// fixed when `next build` runs, so the Docker build takes it as a build argument.
const apiInternalUrl = (process.env.API_INTERNAL_URL || "http://localhost:3001").replace(/\/+$/, "");

const nextConfig: NextConfig = {
  // A self-contained server for the Docker image (apps/web/Dockerfile).
  output: "standalone",
  // Trace from the monorepo root so packages/shared is included.
  outputFileTracingRoot: path.join(import.meta.dirname, "../.."),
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
