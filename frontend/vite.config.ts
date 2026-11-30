import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { cpSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  let outputDirectory = "";
  let publicDirectory = "";
  return {
    plugins: [
      react(),
      tailwindcss(),
      {
        name: "public-assets-without-catalog-backups",
        apply: "build",
        configResolved(config) {
          outputDirectory = resolve(config.root, config.build.outDir);
          publicDirectory = config.publicDir;
        },
        writeBundle() {
          for (const name of readdirSync(publicDirectory)) {
            if (name === "catalog" || name === "catalog-presentation") continue;
            cpSync(
              resolve(publicDirectory, name),
              resolve(outputDirectory, name),
              { recursive: true },
            );
          }
        },
      },
    ],
    build: { copyPublicDir: false },
    server: {
      host: "127.0.0.1",
      proxy: {
        "/uploads": { target: env.API_PROXY_TARGET || "http://localhost:8080" },
        "/api": {
          target: env.API_PROXY_TARGET || "http://localhost:8080",
          // Giữ Host để Spring nhận đúng request cùng origin qua Vite proxy.
          changeOrigin: false,
        },
      },
    },
  };
});
