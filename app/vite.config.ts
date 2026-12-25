import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  // The catalog data lives in ../data, outside the Vite root.
  server: { fs: { allow: [".", "../data"] } },
  // A worker of `npm test` builds and serves its own copy (scripts/test-worker.mjs); every other build uses dist/.
  build: { outDir: process.env.CLIMBING_INC_DIST || "dist", emptyOutDir: true },
  plugins: [
    VitePWA({
      // A new service worker waits until the user presses "Reload" (src/update.ts).
      registerType: "prompt",
      injectRegister: false,
      // Firebase Hosting serves the sign-in handler under /__/auth/. The
      // service worker must not answer those navigations with index.html.
      // The exercise pictures (.webp) are precached with the app, so they show offline (C34).
      workbox: { navigateFallbackDenylist: [/^\/__\//], globPatterns: ["**/*.{js,css,html,webp}"] },
      manifest: {
        name: "climbing-inc",
        short_name: "climbing-inc",
        start_url: "/",
        display: "standalone",
        background_color: "#ffffff",
        theme_color: "#ffffff",
        icons: [
          { src: "icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
          { src: "icon-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
          { src: "icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
          { src: "icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
    }),
  ],
});
