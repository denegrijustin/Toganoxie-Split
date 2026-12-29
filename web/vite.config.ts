import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
export default defineConfig({
  plugins: [react(), VitePWA({
    registerType: 'autoUpdate', includeAssets: ['icon.svg'],
    manifest: { name: 'NOAA weather map', short_name: 'Weather map', description: 'A weather map built on NOAA data.', display: 'standalone', background_color: '#c8d5da', theme_color: '#fbfcfa', start_url: '/', icons: [{ src: '/icon-192.png', sizes: '192x192', type: 'image/png' }, { src: '/icon-512.png', sizes: '512x512', type: 'image/png' }, { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }] },
    workbox: {
      globPatterns: ['**/*.{js,css,html,svg,woff2}', 'data/{base,cities,states}.json', 'fonts/**/0-255.pbf'], globIgnores: ['**/*-ext-*', '**/*vietnamese*'], maximumFileSizeToCacheInBytes: 3e6,
      // Weather data is never cached here. The app keeps one dated copy of the last forecast itself, and never a copy of alerts.
      runtimeCaching: [
        { urlPattern: ({ url, sameOrigin }) => sameOrigin && /^\/(data|fonts)\//.test(url.pathname), handler: 'CacheFirst', options: { cacheName: 'static-data' } },
        { urlPattern: ({ url }) => url.hostname === 'tiles.openfreemap.org', handler: 'StaleWhileRevalidate', options: { cacheName: 'basemap', expiration: { maxEntries: 400, maxAgeSeconds: 2592000 } } },
      ],
    },
  })],
  build: { target: 'es2023', chunkSizeWarningLimit: 1300 }, worker: { format: 'es' }, optimizeDeps: { exclude: ['maplibre-gl'] },
});
