import { fileURLToPath } from "node:url";
import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig(({ mode }) => {
  const mapsKeyName = "VITE_GOOGLE_MAPS_API_KEY";
  const webDirectory = fileURLToPath(new URL(".", import.meta.url));
  const workspaceDirectory = fileURLToPath(new URL("../..", import.meta.url));
  const mapsKey =
    loadEnv(mode, webDirectory, mapsKeyName)[mapsKeyName] ??
    loadEnv(mode, workspaceDirectory, mapsKeyName)[mapsKeyName];

  return {
    plugins: [react(), tailwindcss()],
    define: {
      [`import.meta.env.${mapsKeyName}`]: JSON.stringify(mapsKey ?? ""),
    },
    resolve: {
      alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
    },
    server: {
      host: "localhost",
      port: 5173,
      strictPort: true,
      proxy: {
        "/api": {
          target: process.env.ATLAS_API_PROXY_TARGET ?? "http://localhost:3000",
          changeOrigin: false,
        },
      },
    },
    preview: {
      proxy: {
        "/api": {
          target: process.env.ATLAS_API_PROXY_TARGET ?? "http://localhost:3000",
          changeOrigin: false,
        },
      },
    },
  };
});
