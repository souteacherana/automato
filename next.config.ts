import type { NextConfig } from "next";

// Painel privado que sempre lê dados ao vivo (Trello/YouTube): sem Cache Components.
const nextConfig: NextConfig = {
  turbopack: {
    root: __dirname,
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
