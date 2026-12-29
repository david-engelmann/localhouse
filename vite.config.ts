import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "node:path";

export default defineConfig({
  root: path.resolve(__dirname, "web"),
  publicDir: path.resolve(__dirname, "public"),
  plugins: [react(), tailwindcss()],
  build: {
    outDir: path.resolve(__dirname, "dist"),
    emptyOutDir: true,
    target: "es2022",
    chunkSizeWarningLimit: 1800,
  },
  server: {
    port: 5173,
  },
  test: {
    root: __dirname,
    include: ["test/**/*.test.ts"],
  },
});
