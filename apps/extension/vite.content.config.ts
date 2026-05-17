import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const sharedAlias = new URL("../../packages/shared/src/index.ts", import.meta.url).pathname;

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@ots-live-translate/shared": sharedAlias
    }
  },
  build: {
    emptyOutDir: false,
    outDir: "dist",
    sourcemap: true,
    rollupOptions: {
      input: "src/content.tsx",
      output: {
        entryFileNames: "assets/content.js",
        chunkFileNames: "assets/[name].js",
        assetFileNames: "assets/[name].[ext]",
        format: "iife",
        inlineDynamicImports: true,
        name: "OtsLiveTranslateContent"
      }
    }
  }
});
