import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

// Relative base: the build works at any path (GitHub Pages project sites, a sub-folder, a local server).
export default defineConfig({
  base: './',
  plugins: [
    vue(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      // Icons are generated once from public/icon.svg with `pnpm icons`.
      includeAssets: ['favicon.ico', 'favicon.svg', 'apple-touch-icon-180x180.png'],
      manifest: {
        name: '40C3 Fahrplan duel',
        short_name: '40C3 Duel',
        description: 'Plan your 40C3 talks head-to-head. Everything stays in your browser.',
        theme_color: '#1d2bd8',
        background_color: '#1d2bd8',
        display: 'standalone',
        start_url: './',
        scope: './',
        icons: [
          { src: 'pwa-64x64.png', sizes: '64x64', type: 'image/png' },
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'maskable-icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // The schedule, tags and speaker photos are part of the app, so it works offline at the congress.
        globPatterns: ['**/*.{js,css,html,svg,png,ico,woff2,json,jpg}'],
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        navigateFallback: 'index.html',
      },
    }),
  ],
});
