import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

// GitHub Pages pubblica sotto /nome-repo/: la base si può cambiare con VITE_BASE.
const base = process.env.VITE_BASE ?? '/ScacchiSolo_PHONE/';

export default defineConfig({
  base,
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icons/*.png', 'icons/*.svg'],
      manifest: {
        name: 'Scacchi Solo',
        short_name: 'Scacchi Solo',
        description: 'Scacchi contro il telefono, con un coach che giudica ogni mossa.',
        lang: 'it',
        start_url: base,
        scope: base,
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#1f2933',
        theme_color: '#1f2933',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Il file wasm (1,9 MB) non è qui: lo scarica e lo salva engineLoader.ts, con nuovi tentativi se la rete è debole.
        globPatterns: ['**/*.{js,css,html,png,svg,webmanifest}'],
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        navigateFallback: `${base}index.html`,
      },
    }),
  ],
  test: { include: ['src/**/*.test.ts'] },
});
