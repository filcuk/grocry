import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import fastifyStatic from '@fastify/static';
import fastifyWebsocket from '@fastify/websocket';
import {
  clientMessage,
  eventsQuery,
  grocryEvent,
  type EventsPage,
  type GrocryEvent,
  type ServerMessage,
} from '@grocry/shared';
import Fastify, { type FastifyServerOptions } from 'fastify';
import type { WebSocket } from 'ws';
import type { EventStore } from './db.js';

export interface AppOptions {
  store: EventStore;
  /** Directory with the built web app. Not served if missing. */
  staticDir?: string | undefined;
  logger?: FastifyServerOptions['logger'];
  /** Interval for WebSocket keep-alive pings. */
  pingIntervalMs?: number;
}

const MAX_MESSAGE_BYTES = 1024 * 1024;

export async function buildApp({
  store,
  staticDir,
  logger = false,
  pingIntervalMs = 30_000,
}: AppOptions) {
  const app = Fastify({ logger });
  await app.register(fastifyWebsocket, { options: { maxPayload: MAX_MESSAGE_BYTES } });

  const clients = new Set<WebSocket>();
  const alive = new WeakSet<WebSocket>();

  const send = (socket: WebSocket, message: ServerMessage) => {
    if (socket.readyState === socket.OPEN) socket.send(JSON.stringify(message));
  };

  const ping = setInterval(() => {
    for (const socket of clients) {
      if (!alive.has(socket)) {
        socket.terminate();
        continue;
      }
      alive.delete(socket);
      socket.ping();
    }
  }, pingIntervalMs);
  app.addHook('onClose', async () => {
    clearInterval(ping);
    for (const socket of clients) socket.terminate();
  });

  app.get('/healthz', { logLevel: 'silent' }, async () => ({ ok: true, lastSeq: store.lastSeq() }));

  app.get('/api/events', async (request, reply): Promise<EventsPage | undefined> => {
    const query = eventsQuery.safeParse(request.query);
    if (!query.success) {
      await reply.code(400).send({ error: 'Invalid query', issues: query.error.issues });
      return;
    }
    const { since, limit } = query.data;
    const events = store.since(since, limit + 1);
    const hasMore = events.length > limit;
    if (hasMore) events.pop();
    return { events, lastSeq: events.at(-1)?.seq ?? since, hasMore };
  });

  app.get('/ws', { websocket: true }, (socket) => {
    clients.add(socket);
    alive.add(socket);
    socket.on('pong', () => alive.add(socket));
    socket.on('close', () => clients.delete(socket));

    socket.on('message', (raw) => {
      let parsed: unknown;
      try {
        parsed = JSON.parse(raw.toString());
      } catch {
        send(socket, { type: 'error', reason: 'Invalid JSON' });
        return;
      }
      const message = clientMessage.safeParse(parsed);
      if (!message.success) {
        send(socket, { type: 'error', reason: 'Invalid message' });
        return;
      }

      if (message.data.type === 'ping') {
        send(socket, { type: 'pong' });
        return;
      }

      const valid: GrocryEvent[] = [];
      const rejected: string[] = [];
      for (const candidate of message.data.events) {
        const event = grocryEvent.safeParse(candidate);
        if (event.success) valid.push(event.data);
        else rejected.push(idOf(candidate));
      }

      if (rejected.length > 0) {
        send(socket, { type: 'reject', ids: rejected, reason: 'Invalid event' });
      }
      if (valid.length === 0) return;

      let stored;
      try {
        stored = store.insert(valid);
      } catch (err) {
        app.log.error(err, 'Failed to store events');
        send(socket, { type: 'error', reason: 'Storage failure' });
        return;
      }
      send(socket, { type: 'ack', ids: valid.map((e) => e.id) });
      if (stored.length > 0) {
        const broadcast: ServerMessage = { type: 'events', events: stored };
        for (const client of clients) send(client, broadcast);
      }
    });
  });

  if (staticDir && existsSync(resolve(staticDir, 'index.html'))) {
    await app.register(fastifyStatic, { root: resolve(staticDir), wildcard: false });
    // SPA fallback: unknown GET routes outside /api and /ws get the app shell.
    app.setNotFoundHandler(async (request, reply) => {
      if (request.method === 'GET' && !/^\/(api|ws)(\/|$)/.test(request.url)) {
        return reply.sendFile('index.html');
      }
      return reply.code(404).send({ error: 'Not found' });
    });
  }

  return app;
}

function idOf(candidate: unknown): string {
  if (typeof candidate === 'object' && candidate !== null && 'id' in candidate) {
    const { id } = candidate as { id: unknown };
    if (typeof id === 'string') return id;
  }
  return '';
}
