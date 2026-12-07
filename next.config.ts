import type { NextConfig } from "next";

const appwritePackaging = process.env.HFT_CI_VERIFIED_APPWRITE_BUILD === "1";

const nextConfig: NextConfig = {
  allowedDevOrigins: ["127.0.0.1", "localhost"],
  // Keep the development overlay launcher from covering mobile navigation.
  devIndicators: false,
  serverExternalPackages: ["sharp"],
  typescript: {
    // The Appwrite packaging job relies on the separate required CI typecheck.
    ignoreBuildErrors: appwritePackaging,
  },
  ...(appwritePackaging ? { experimental: { cpus: 1 } } : {}),
};

export default nextConfig;
