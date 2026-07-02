import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    host: true,
    port: 4173,
    proxy: {
      "/api": {
        target: "https://gateway.codepilot.my.id/v1",
        changeOrigin: true,
        secure: true,
        rewrite: (path) => path.replace(/^\/api/, ""),
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36",
          "Accept": "application/json",
          "Origin": "https://gateway.codepilot.my.id",
          "Referer": "https://gateway.codepilot.my.id/",
        },
      },
    },
  },
});
