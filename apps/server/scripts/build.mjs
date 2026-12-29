import { build } from 'esbuild';

// Bundle the server and @grocry/shared into one file; keep npm deps external
// so native modules (better-sqlite3) load from node_modules.
await build({
  entryPoints: ['src/main.ts'],
  outfile: 'dist/main.js',
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  sourcemap: true,
  external: ['better-sqlite3', 'fastify', '@fastify/*', 'ws', 'zod'],
  logLevel: 'info',
});
