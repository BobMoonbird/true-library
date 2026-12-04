import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// ADR-001: production lives at https://bobmoonbird.github.io/true-library/,
// dev at http://127.0.0.1:5173/ (both registered as Spotify redirect URIs).
export const PROD_BASE = '/true-library/'

export default defineConfig(({ command, isPreview }) => ({
  base: command === 'build' || isPreview ? PROD_BASE : '/',
  plugins: [react()],
  server: { host: '127.0.0.1', port: 5173, strictPort: true },
  preview: { host: '127.0.0.1', port: 4173, strictPort: true },
  envDir: '.',
}))
