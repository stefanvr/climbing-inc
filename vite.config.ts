import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  plugins: [
    VitePWA({
      registerType: "autoUpdate",
      injectRegister: false,
      // Firebase Hosting serves the sign-in handler under /__/auth/. The
      // service worker must not answer those navigations with index.html.
      workbox: { navigateFallbackDenylist: [/^\/__\//] },
      manifest: {
        // PROVISIONAL: hello-world wording, not settled by the user
        name: "climbing-inc",
        short_name: "climbing-inc",
        start_url: "/",
        display: "standalone",
        background_color: "#ffffff",
        theme_color: "#ffffff",
        // The icons are placeholders, not a designed icon.
        icons: [
          { src: "icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "icon-512.png", sizes: "512x512", type: "image/png" },
        ],
      },
    }),
  ],
});
