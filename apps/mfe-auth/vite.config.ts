import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import federation from "@originjs/vite-plugin-federation";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  plugins: [
    react(),
    federation({
      name: "mfeAuth",
      filename: "remoteEntry.js",
      exposes: {
        "./App": "./src/App",
        "./LoginPage": "./src/pages/LoginPage",
        "./RegisterPage": "./src/pages/RegisterPage",
      },
      shared: ["react", "react-dom", "react-router-dom", "zustand"],
    }),
      VitePWA({
        // "prompt": src/lib/app-update.ts decides when the new version takes over
        // (at once on start-up or in the background, otherwise after asking), so
        // a phone never keeps the copy it first stored, and a half-filled form is
        // never reloaded away.
        registerType: "prompt",
        includeAssets: ["favicon.ico", "apple-touch-icon.png", "pwa-192.png", "pwa-512.png"],
        manifest: {
          name: "SathSuwā",
          short_name: "SathSuwā",
          description: "AI-Powered Companion Animal Health Support",
          theme_color: "#117365",
          background_color: "#ffffff",
          display: "standalone",
          orientation: "portrait",
          scope: "/",
          start_url: "/",
          icons: [
            { src: "/pwa-192.png", sizes: "192x192", type: "image/png" },
            { src: "/pwa-512.png", sizes: "512x512", type: "image/png", purpose: "any maskable" },
          ],
        },
        workbox: {
          globPatterns: ["**/*.{js,css,html,ico,png,svg,woff2}"],
          // Push + notification-click handlers (public/push-sw.js).
          importScripts: ["push-sw.js"],
          // The app bundle is unminified (build.minify: false) and ~3 MB; the
          // default 2 MiB cap made production builds (mfe-public) fail.
          maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
          runtimeCaching: [
            {
              urlPattern: /^https?:\/\/localhost:4000\/api\/.*/i,
              handler: "NetworkFirst",
              options: { cacheName: "api-cache" },
            },
          ],
        },
        // The container serves `vite dev`, so enable the SW there too (otherwise
        // the PWA is only active in a production build).
        devOptions: { enabled: true, type: "module" },
      }),
  ],
  build: { target: "esnext", minify: false, cssCodeSplit: false },
  // `vite preview` is the public build (docker-compose "mfe-public"): it serves
  // the API from the same origin and accepts the Cloudflare tunnel's hostname.
  preview: {
    allowedHosts: [".trycloudflare.com", "identify-whinny-cornhusk.ngrok-free.dev"],
    proxy: { "/api": { target: process.env.API_PROXY_TARGET || "http://localhost:4000", changeOrigin: true } },
  },
});
