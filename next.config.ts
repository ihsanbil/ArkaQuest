import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Cache Components sengaja DIMATIKAN: fitur itu menyembunyikan (bukan melepas) halaman
  // saat navigasi via React <Activity>, sehingga Canvas WebGL + fisika arena tetap hidup
  // di latar belakang. ArkaQuest tidak butuh caching server, jadi siklus hidup klasik dipakai.
  cacheComponents: false,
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
