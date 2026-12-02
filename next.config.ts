import type { NextConfig } from "next";

// cacheComponents ficou desligado de propósito: todas as páginas do Ciclo
// dependem do usuário escolhido (cookie) e do banco, então são sempre dinâmicas.
const nextConfig: NextConfig = {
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
