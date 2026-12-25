/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig } from 'vite'
import { execSync } from 'node:child_process'

const gitSha = (() => {
  try {
    return execSync('git rev-parse --short HEAD').toString().trim()
  } catch {
    return 'dev'
  }
})()

// Served from https://majesticfacesweater.com/spellbook/ (GitHub Pages; the repo's name is the path).
// It was /wizard-spellbook/ until 2026-12: a redirect repo of that name sends old installs here.
export default defineConfig({
  base: '/spellbook/',
  define: { __BUILD_ID__: JSON.stringify(gitSha) },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg'],
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,json,woff2}'],
      },
      manifest: {
        name: 'Spellbook',
        short_name: 'Spellbook',
        description: 'D&D 3.5e spellbooks, spell preparation and daily casting',
        theme_color: '#3b2a1a',
        background_color: '#f4ead5',
        display: 'standalone',
        orientation: 'portrait',
        start_url: '.',
        scope: '.',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
  test: {
    include: ['src/**/*.test.ts'],
  },
})
