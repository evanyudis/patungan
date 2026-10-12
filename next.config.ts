import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async redirects() {
    return [
      {
        source: "/craft/tear-receipt",
        destination: "/craft/lunas-tear-row",
        permanent: true,
      },
    ];
  },
};

export default nextConfig;
