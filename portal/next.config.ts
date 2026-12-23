import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  experimental: {
    // Dev replays fetch responses (even no-store) across HMR refreshes; Lichess
    // sync writes them to the DB, so always fetch fresh.
    serverComponentsHmrCache: false,
  },
  partialPrefetching: true,
  turbopack: {
    // Pin the root: the parent folder has its own lockfile (main site).
    root: __dirname,
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
