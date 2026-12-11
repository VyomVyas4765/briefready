import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import pkg from './package.json' with { type: 'json' };
import { extensionZip } from './plugins/extensionZip.ts';
import { routePreload } from './plugins/routePreload.ts';

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    routePreload(),
    // The browser extension, packed for download from /extension.
    extensionZip(),
    // Installable app (docs/01 F24): the app shell, fonts and the samples work offline, quick mode analyses
    // offline, and the installed app accepts text shared from WhatsApp and other apps (Android).
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: 'script-defer',
      includeAssets: ['favicon.ico', 'apple-touch-icon.png'],
      manifest: {
        name: 'BriefReady',
        short_name: 'BriefReady',
        description:
          "Turn a vague client request into a brief you can quote on: what's confirmed, what's unclear, what's missing, and the questions to ask.",
        id: '/app',
        start_url: '/app',
        scope: '/',
        display: 'standalone',
        background_color: '#ffffff',
        theme_color: '#ffffff',
        icons: [
          { src: '/brand/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/brand/icon-512.png', sizes: '512x512', type: 'image/png' },
          {
            src: '/brand/icon-maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
        // Android: "Share → BriefReady" from WhatsApp opens Home with the text pre-filled.
        share_target: {
          action: '/share-target',
          method: 'GET',
          params: { title: 'title', text: 'text', url: 'url' },
        },
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,woff2,svg,png,ico,json,webmanifest}'],
        // The PDF renderer (~470 KB gzip) is cached the first time it's used, not on install.
        globIgnores: ['**/og-image.*', '**/exportPdf-*.js'],
        maximumFileSizeToCacheInBytes: 600 * 1024,
        navigateFallback: '/index.html',
        // Downloads (the extension's zip) must come from the server, never as the app's page.
        navigateFallbackDenylist: [/^\/api\//, /^\/downloads\//],
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.pathname.startsWith('/assets/'),
            handler: 'CacheFirst',
            options: { cacheName: 'assets', expiration: { maxEntries: 80 } },
          },
        ],
      },
    }),
  ],
  build: {
    // Only the PDF renderer (~1.2 MB, ~470 KB gzipped) is above Vite's 500 KB default, and it loads on first
    // use of Export PDF, never with a page. Anything else this large should still warn.
    chunkSizeWarningLimit: 1300,
  },
  // Shown in Settings → About.
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  server: {
    port: 5173,
    // In development the API runs on :8787; proxying keeps requests same-origin (no CORS needed).
    proxy: {
      // End-to-end tests point this at their own mock API.
      '/api': process.env.API_PROXY_TARGET ?? 'http://localhost:8787',
    },
  },
});
