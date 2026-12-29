import {
  MAX_SHARE_DAYS,
  SHARE_GONE_CODE,
  createShareBody,
  eventsQuery,
  type Share,
  type ShareGone,
  type ShareInfo,
} from '@grocry/shared';
import type { FastifyInstance, FastifyReply } from 'fastify';
import type { ShareStore } from './db.js';
import { SyncHub, eventsPage } from './hub.js';

/**
 * Limits for shares, which anyone with the link can write to without logging in.
 * Together they cap the disk space at about 1 GB.
 */
export const SHARE_LIMITS = {
  shares: 100,
  eventsPerShare: 5000,
  eventBytes: 2048,
  clientsPerShare: 50,
  messagesPer10s: 200,
};

const DAY_MS = 24 * 60 * 60 * 1000;
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

export interface ShareOptions {
  shares: ShareStore;
  limits?: Partial<typeof SHARE_LIMITS>;
  /** How often to delete expired shares. They stop working at once either way. */
  sweepIntervalMs?: number;
}

/**
 * Temporary lists for people without a login.
 *
 * - `/api/shares` manages them and must stay behind the proxy's authentication.
 * - `/share/<id>/…` is public. Nothing under it may read or write the main list.
 */
export function registerShares(
  app: FastifyInstance,
  { shares, limits: overrides, sweepIntervalMs = 60_000 }: ShareOptions,
) {
  const limits = { ...SHARE_LIMITS, ...overrides };
  const hubs = new Map<string, SyncHub>();

  const hubOf = (id: string): SyncHub => {
    let hub = hubs.get(id);
    if (!hub) {
      hub = new SyncHub(shares.log(id, limits.eventsPerShare), {
        onError: (err) => app.log.error(err, 'Failed to store shared events'),
        isOpen: () => shares.get(id) !== undefined,
        closedCode: SHARE_GONE_CODE,
        refuse: (event) =>
          Buffer.byteLength(JSON.stringify(event)) > limits.eventBytes ? 'Event too large' : null,
        maxClients: limits.clientsPerShare,
        maxMessagesPer10s: limits.messagesPer10s,
      });
      hubs.set(id, hub);
    }
    return hub;
  };

  const sweep = () => {
    try {
      shares.purgeExpired();
    } catch (err) {
      app.log.error(err, 'Failed to delete expired shares');
    }
    for (const [id, hub] of hubs) {
      if (!shares.get(id)) hub.close();
      if (hub.size === 0) hubs.delete(id);
    }
  };
  sweep();
  const sweeper = setInterval(sweep, sweepIntervalMs);
  app.addHook('onClose', async () => clearInterval(sweeper));

  // Unknown, expired and deleted shares look the same.
  const find = async (id: string, reply: FastifyReply): Promise<Share | undefined> => {
    const share = UUID.test(id) ? shares.get(id) : undefined;
    if (!share) {
      const body: ShareGone = { error: 'This list no longer exists', gone: true };
      await reply.code(404).send(body);
    }
    return share;
  };

  // The link is the only secret, so keep it out of search engines and referrers.
  app.addHook('onRequest', async (request, reply) => {
    if (!request.url.startsWith('/share/')) return;
    reply.header('X-Robots-Tag', 'noindex, nofollow');
    reply.header('Referrer-Policy', 'no-referrer');
  });

  app.get('/api/shares', async (): Promise<Share[]> => shares.list());

  app.post('/api/shares', async (request, reply): Promise<Share | undefined> => {
    const body = createShareBody.safeParse(request.body);
    if (!body.success) {
      await reply.code(400).send({ error: 'Invalid share', issues: body.error.issues });
      return;
    }
    const expiresAt = Date.parse(body.data.expiresAt);
    const now = Date.now();
    if (expiresAt <= now || expiresAt > now + MAX_SHARE_DAYS * DAY_MS) {
      await reply
        .code(400)
        .send({ error: `The expiry must be within the next ${MAX_SHARE_DAYS} days` });
      return;
    }
    if (shares.list().length >= limits.shares) {
      await reply.code(409).send({ error: 'Too many shared lists. Delete one first.' });
      return;
    }
    reply.code(201);
    return shares.create(expiresAt);
  });

  app.delete<{ Params: { id: string } }>('/api/shares/:id', async (request, reply) => {
    const { id } = request.params;
    shares.delete(id);
    hubs.get(id)?.close();
    hubs.delete(id);
    return reply.code(204).send();
  });

  app.get<{ Params: { id: string } }>(
    '/share/:id/api/info',
    async (request, reply): Promise<ShareInfo | undefined> => {
      const share = await find(request.params.id, reply);
      return share && { expiresAt: share.expiresAt };
    },
  );

  app.get<{ Params: { id: string } }>('/share/:id/api/events', async (request, reply) => {
    const share = await find(request.params.id, reply);
    if (!share) return;
    const query = eventsQuery.safeParse(request.query);
    if (!query.success) {
      return reply.code(400).send({ error: 'Invalid query', issues: query.error.issues });
    }
    const log = shares.log(share.id, limits.eventsPerShare);
    return eventsPage(log, query.data.since, query.data.limit);
  });

  app.get<{ Params: { id: string } }>(
    '/share/:id/ws',
    {
      websocket: true,
      // Before the upgrade, so an unknown share gets a plain 404.
      preValidation: async (request, reply) => {
        await find(request.params.id, reply);
      },
    },
    (socket, request) => hubOf(request.params.id).connect(socket),
  );

  return {
    status: (id: string): 'open' | 'gone' | 'invalid' => {
      if (!UUID.test(id)) return 'invalid';
      return shares.get(id) ? 'open' : 'gone';
    },
    ping: () => hubs.forEach((hub) => hub.ping()),
    terminate: () => hubs.forEach((hub) => hub.terminate()),
  };
}
