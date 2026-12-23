/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// The live site is served from https://jneal6608-tech.github.io/musipal/
// so every file path starts with /musipal/.
export default defineConfig({
  base: '/musipal/',
  plugins: [
    react(),
    {
      // The speech engine is fetched (and saved) only when speech is first used,
      // so the 27 MB copy the bundler would add to the site is never needed.
      name: 'drop-unused-speech-engine',
      generateBundle(_, bundle) {
        for (const f of Object.keys(bundle)) if (f.endsWith('.wasm')) delete bundle[f]
      },
    },
    // Makes MusicPal installable and able to run with no internet.
    VitePWA({
      // Ask before updating, so an update never interrupts a recording.
      registerType: 'prompt',
      includeAssets: ['icon.svg', 'worklets/*.js'],
      manifest: {
        name: 'MusicPal',
        short_name: 'MusicPal',
        description:
          'Practice gym for rapping, singing, producing and songwriting. You make everything — MusicPal teaches, explains and measures.',
        start_url: './',
        scope: './',
        display: 'standalone',
        background_color: '#15121f',
        theme_color: '#15121f',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          { src: 'icon.svg', sizes: 'any', type: 'image/svg+xml' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2,txt}'],
        // The word-sound list is 2.4 MB. Keep it on the device so rhyme tools work offline.
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
      },
    }),
  ],
  worker: { format: 'es' },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
})
