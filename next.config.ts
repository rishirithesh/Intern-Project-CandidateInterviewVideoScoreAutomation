import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "export",
  serverExternalPackages: [],
  experimental: {},
  // Allow specific dev origins to access Next.js dev resources (HMR, fonts)
  // Add any dev host addresses that need access during local development.
  // See: https://nextjs.org/docs/app/api-reference/config/next-config-js/allowedDevOrigins
  // Example: ['172.23.192.1']
  allowedDevOrigins: ["172.23.192.1"],
};

export default nextConfig;
