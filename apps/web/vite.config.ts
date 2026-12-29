import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vitest/config';

const server = process.env.GROCRY_SERVER ?? 'http://localhost:3000';

export default defineConfig({
  plugins: process.env.VITEST
    ? []
    : [
        sveltekit({
          // Client-only SPA: every route falls back to index.html, which the
          // Node server also serves for unknown paths.
          adapter: adapter({ fallback: 'index.html' }),
        }),
      ],
  server: {
    proxy: {
      '/api': server,
      '/healthz': server,
      '/ws': { target: server.replace(/^http/, 'ws'), ws: true },
    },
  },
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
    setupFiles: ['src/test-setup.ts'],
  },
});
