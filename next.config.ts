import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["unpdf", "@napi-rs/canvas", "tesseract.js"],
  devIndicators: false,
  experimental: {
    proxyClientMaxBodySize: "210mb",
  },
};

export default nextConfig;
