import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// ADR-001: production lives at https://bobmoonbird.github.io/true-library/,
// dev at http://127.0.0.1:5173/ (both registered as Spotify redirect URIs).
export const PROD_BASE = '/true-library/'

export default defineConfig(({ command, isPreview }) => ({
  base: command === 'build' || isPreview ? PROD_BASE : '/',
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      manifest: {
        name: 'True Library',
        short_name: 'True Library',
        description: 'Your Spotify albums, back on a shelf.',
        start_url: './#/room',
        scope: './',
        display: 'standalone',
        background_color: '#F4EEE3',
        theme_color: '#1E1A16',
        icons: [
          { src: 'icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
          { src: 'icon-maskable.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'maskable' },
        ],
      },
      workbox: {
        navigateFallback: null,
        globPatterns: ['**/*.{js,css,html,svg,woff2}'],
        runtimeCaching: [
          {
            // Spotify cover art: cache-first, shown as-is
            urlPattern: ({ url }) => url.hostname === 'i.scdn.co' || url.hostname.endsWith('.spotifycdn.com'),
            handler: 'CacheFirst',
            options: {
              cacheName: 'covers',
              expiration: { maxEntries: 1500, maxAgeSeconds: 60 * 60 * 24 * 60 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
    }),
  ],
  server: { host: '127.0.0.1', port: 5173, strictPort: true },
  preview: { host: '127.0.0.1', port: 4173, strictPort: true },
  envDir: '.',
}))
