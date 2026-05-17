import { defineConfig } from "vite";

const sharedAlias = new URL("../../packages/shared/src/index.ts", import.meta.url).pathname;
const realtimeClientAlias = new URL("../../packages/realtime-client/src/index.ts", import.meta.url).pathname;

export default defineConfig({
  resolve: {
    alias: {
      "@ots-live-translate/realtime-client": realtimeClientAlias,
      "@ots-live-translate/shared": sharedAlias
    }
  },
  build: {
    emptyOutDir: true,
    outDir: "dist",
    sourcemap: true,
    rollupOptions: {
      input: {
        background: "src/background.ts",
        offscreen: "src/offscreen.ts"
      },
      output: {
        entryFileNames: "assets/[name].js",
        chunkFileNames: "assets/[name].js",
        assetFileNames: "assets/[name].[ext]",
        format: "es"
      }
    }
  }
});
