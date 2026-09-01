import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, ".", "");

  return {
    plugins: [react()],

    build: {
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes("recharts")) return "charts";
            if (id.includes("firebase")) return "firebase";
            if (id.includes("react-router") || id.includes("react-dom")) {
              return "react";
            }
            if (id.includes("@reduxjs/toolkit") || id.includes("react-redux")) {
              return "state";
            }
          },
        },
      },
    },

    server: {
      port: 3000,
      proxy: {
        "/api": {
          target: env.VITE_DEV_API_TARGET || "http://localhost:8800",
          changeOrigin: true,
        },
      },
    },
  };
});
