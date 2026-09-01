import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";

// Vite отклоняет запросы с чужим Host, поэтому домен, под которым приложение
// стоит за обратным прокси, нужно объявить явно.
// https://vitejs.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, ".", "");
  const previewAllowedHosts = (env.PREVIEW_ALLOWED_HOSTS || "")
    .split(",")
    .map((host) => host.trim())
    .filter(Boolean);

  return {
    plugins: [react()],

    build: {
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (!id.includes("node_modules")) return undefined;

            if (/node_modules\/(react|react-dom|react-router-dom)\//.test(id)) {
              return "vendor-react";
            }

            if (/node_modules\/(@reduxjs\/toolkit|react-redux)\//.test(id)) {
              return "vendor-redux";
            }

            if (
              /node_modules\/(@headlessui\/react|react-icons|sonner)\//.test(id)
            ) {
              return "vendor-ui";
            }

            if (id.includes("node_modules/recharts/")) {
              return "vendor-charts";
            }

            return undefined;
          },
        },
      },
    },

    preview: {
      port: 3000,
      allowedHosts: previewAllowedHosts,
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
