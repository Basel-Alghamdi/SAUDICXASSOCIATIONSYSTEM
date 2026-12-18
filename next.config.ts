import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Cache Components is off on purpose: every page here is per-user and auth-gated.
  // The Next.js dev badge sat on top of the «مدار» button in the corner (local only).
  devIndicators: false,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  experimental: {
    serverActions: { bodySizeLimit: "8mb" }, // screenshots on tickets
  },
};

export default nextConfig;
