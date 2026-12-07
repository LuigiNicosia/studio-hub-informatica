import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // unpdf usa pdf.js: lo lasciamo fuori dal bundle server
  serverExternalPackages: ["unpdf"],
};

export default nextConfig;
