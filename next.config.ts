import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async redirects() {
    return [
      {
        source: "/craft/tear-receipt",
        destination: "/craft/receipt-printer",
        permanent: true,
      },
      { source: "/craft/lunas-tear-row", destination: "/craft/receipt-printer", permanent: true },
      { source: "/craft/lunas-stamp", destination: "/craft/receipt-printer", permanent: true },
      { source: "/craft/paid-button", destination: "/craft/receipt-printer", permanent: true },
    ];
  },
};

export default nextConfig;
