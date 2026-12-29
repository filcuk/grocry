import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import fastifyStatic from '@fastify/static';
import fastifyWebsocket from '@fastify/websocket';
import { eventsQuery, type EventsPage } from '@grocry/shared';
import Fastify, { type FastifyServerOptions } from 'fastify';
import type { EventStore } from './db.js';
import { SyncHub, eventsPage } from './hub.js';
import { registerSharePages } from './sharePages.js';
import { registerShares, type ShareOptions } from './shares.js';

export interface AppOptions {
  store: EventStore;
  /** Directory with the built web app. Not served if missing. */
  staticDir?: string | undefined;
  logger?: FastifyServerOptions['logger'];
  /** Interval for WebSocket keep-alive pings. */
  pingIntervalMs?: number;
  shareOptions?: Omit<ShareOptions, 'shares'>;
}

const MAX_MESSAGE_BYTES = 1024 * 1024;

export async function buildApp({
  store,
  staticDir,
  logger = false,
  pingIntervalMs = 30_000,
  shareOptions,
}: AppOptions) {
  const app = Fastify({ logger });
  await app.register(fastifyWebsocket, { options: { maxPayload: MAX_MESSAGE_BYTES } });

  const hub = new SyncHub(store, {
    onError: (err) => app.log.error(err, 'Failed to store events'),
  });
  const shared = registerShares(app, { shares: store.shares, ...shareOptions });

  const ping = setInterval(() => {
    hub.ping();
    shared.ping();
  }, pingIntervalMs);
  app.addHook('onClose', async () => {
    clearInterval(ping);
    hub.terminate();
    shared.terminate();
  });

  app.get('/healthz', { logLevel: 'silent' }, async () => ({ ok: true, lastSeq: store.lastSeq() }));

  app.get('/api/events', async (request, reply): Promise<EventsPage | undefined> => {
    const query = eventsQuery.safeParse(request.query);
    if (!query.success) {
      await reply.code(400).send({ error: 'Invalid query', issues: query.error.issues });
      return;
    }
    return eventsPage(store, query.data.since, query.data.limit);
  });

  app.get('/ws', { websocket: true }, (socket) => hub.connect(socket));

  if (staticDir && existsSync(resolve(staticDir, 'index.html'))) {
    await app.register(fastifyStatic, { root: resolve(staticDir), wildcard: false });
    registerSharePages(app, resolve(staticDir), shared.status);
    // SPA fallback: unknown GET routes outside the APIs and shares get the app shell.
    app.setNotFoundHandler(async (request, reply) => {
      if (request.method === 'GET' && !/^\/(api|ws|share)(\/|$)/.test(request.url)) {
        return reply.sendFile('index.html');
      }
      return reply.code(404).send({ error: 'Not found' });
    });
  }

  return app;
}
