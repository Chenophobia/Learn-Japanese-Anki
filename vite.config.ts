import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  root: "src/client",
  publicDir: "../../static",
  plugins: [react(), tailwindcss()],
  build: { outDir: "../../build/client", emptyOutDir: true },
  server: { proxy: { "/api": "http://127.0.0.1:3001", "/logout": "http://127.0.0.1:3001" } },
});
