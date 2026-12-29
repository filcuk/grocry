import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import type { FastifyInstance } from 'fastify';

/** Would turn the guest page into an installed app, or look for files outside `/share/`. */
const NOT_FOR_GUESTS = /^(index\.html|manifest\.webmanifest|sw\.js|workbox-.*)$/;

/**
 * Makes the app run below `base`: SvelteKit reads its base path from the page, so guests
 * get the same build. Everything the page loads then comes from below `base` as well.
 */
export function shellFor(html: string, base: string): string {
  return html
    .replace(/<link rel="manifest"[^>]*>/, '')
    .replace(/\bbase: ""/, `base: ${JSON.stringify(base)}`)
    .replace(/(href=|import\()"\/(?!\/)/g, `$1"${base}/`);
}

/** Serves the web app to guests at `/share/<id>`. Needs `@fastify/static` for `sendFile`. */
export function registerSharePages(
  app: FastifyInstance,
  staticDir: string,
  status: (id: string) => 'open' | 'gone' | 'invalid',
) {
  const html = readFileSync(join(staticDir, 'index.html'), 'utf8');
  if (!/\bbase: ""/.test(html)) {
    app.log.error('No base path found in index.html; shared lists will not open');
  }
  const files = new Set(
    readdirSync(staticDir, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => join(entry.parentPath, entry.name).slice(staticDir.length + 1))
      .map((file) => file.replaceAll('\\', '/'))
      .filter((file) => !NOT_FOR_GUESTS.test(file)),
  );

  for (const url of ['/share/:id', '/share/:id/*']) {
    app.get<{ Params: { id: string; '*'?: string } }>(url, async (request, reply) => {
      const { id, '*': path = '' } = request.params;
      const state = status(id);
      if (state === 'invalid' || /^(api|ws|_app)(\/|$)/.test(path)) {
        if (state === 'invalid' || !files.has(path)) {
          return reply.code(404).send({ error: 'Not found' });
        }
      }
      if (files.has(path)) return reply.sendFile(path);
      // A share that is gone gets the app too, which then says so.
      return reply
        .code(state === 'open' ? 200 : 404)
        .header('Cache-Control', 'no-cache')
        .type('text/html; charset=utf-8')
        .send(shellFor(html, `/share/${id}`));
    });
  }
}
