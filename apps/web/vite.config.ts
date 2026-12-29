import adapter from '@sveltejs/adapter-static';
import { withPwa } from '@vite-pwa/sveltekit';
import { defineConfig } from 'vitest/config';

const server = process.env.GROCRY_SERVER ?? 'http://localhost:3000';

// Icons are exported from `design/icon-concepts.html` (GRCY-18) and live in `static/icons/`.
// Nothing here generates artwork; missing files are simply not precached.
const icons = [
  { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
  { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
  { src: '/icons/icon-512-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
];

export default defineConfig({
  plugins: process.env.VITEST
    ? []
    : withPwa(
        {
          // Client-only SPA: every route falls back to index.html, which the
          // Node server also serves for unknown paths.
          adapter: adapter({ fallback: 'index.html' }),
        },
        {
          // SvelteKit builds with a relative base; without this, opening a nested page
          // looks for the service worker next to it (`/items/sw.js`) and fails.
          base: '/',
          scope: '/',
          strategies: 'generateSW',
          registerType: 'prompt',
          // Registered from the root layout via `virtual:pwa-register/svelte`.
          injectRegister: false,
          manifest: {
            id: '/',
            name: 'Grocry',
            short_name: 'Grocry',
            description: 'Offline-first shared shopping list',
            lang: 'en-GB',
            start_url: '/',
            scope: '/',
            display: 'standalone',
            orientation: 'portrait',
            background_color: '#f7f7f4',
            theme_color: '#2f7d4f',
            icons,
          },
          kit: {
            adapterFallback: 'index.html',
            spa: true,
          },
          generateSW: {
            // Must match a precached URL (`kit.adapterFallback`), or the worker fails to start.
            navigateFallback: 'index.html',
            // Never serve the app shell for sync endpoints, or for shares, which have their own.
            navigateFallbackDenylist: [/^\/api\//, /^\/ws$/, /^\/healthz$/, /^\/share\//],
            cleanupOutdatedCaches: true,
            // Serve the first visit too, so the app works offline without a reload.
            clientsClaim: true,
            // The SvelteKit integration adds a `prerendered/**` pattern; nothing is prerendered.
            globStrict: false,
          },
          devOptions: { enabled: false },
        },
      ),
  server: {
    proxy: {
      '/api': server,
      '/healthz': server,
      // Shares run the last build, because only the server can set their base path.
      '/share': { target: server, ws: true },
      '/ws': { target: server.replace(/^http/, 'ws'), ws: true },
    },
  },
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
    setupFiles: ['src/test-setup.ts'],
  },
});
