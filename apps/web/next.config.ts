import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["@empire/db", "@empire/game", "@empire/protocol"],
  // Tells the browser whether this site has accounts, without another variable to set.
  env: {
    NEXT_PUBLIC_HAS_ACCOUNTS: process.env.DATABASE_URL && process.env.GOOGLE_CLIENT_ID ? "1" : "",
  },
  cacheComponents: true,
  partialPrefetching: true,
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
