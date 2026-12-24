import { defineConfig } from "vite";
import tailwindcss from "@tailwindcss/vite";
export default defineConfig({
  base: "./",
  envDir: false,
  publicDir: false,
  plugins: [tailwindcss()],
  build: { emptyOutDir: false },
});
