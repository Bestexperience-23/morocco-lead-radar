import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: [
    "playwright",
    "exceljs",
    "googleapis",
    "nodemailer",
    "undici",
    "socks-proxy-agent",
    "https-proxy-agent",
    "robots-parser"
  ]
};

export default nextConfig;
