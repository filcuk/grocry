import { randomUUID } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  DEFAULT_LIST_ID,
  HlcClock,
  SHARE_GONE_CODE,
  type EventsPage,
  type GrocryEvent,
  type ServerMessage,
  type Share,
} from '@grocry/shared';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { WebSocket } from 'ws';
import { buildApp } from '../src/app.js';
import { openEventStore, type EventStore } from '../src/db.js';

const DAY = 24 * 60 * 60 * 1000;
const clock = new HlcClock('guest');

let store: EventStore;
let app: Awaited<ReturnType<typeof buildApp>>;
let baseUrl: string;

beforeEach(async () => {
  store = openEventStore(':memory:');
  app = await buildApp({
    store,
    shareOptions: {
      limits: { shares: 3, eventsPerShare: 3, clientsPerShare: 2, messagesPer10s: 5 },
      sweepIntervalMs: 20,
    },
  });
  baseUrl = await app.listen({ host: '127.0.0.1', port: 0 });
});

afterEach(async () => {
  await app.close();
  store.close();
});

const added = (itemId = 'bakery.pastry.danish', extra: object = {}) =>
  ({
    id: randomUUID(),
    type: 'list.item_added',
    listId: DEFAULT_LIST_ID,
    itemId,
    payload: {},
    ts: clock.now(),
    clientId: 'guest',
    ...extra,
  }) as GrocryEvent;

const post = (body: unknown) =>
  fetch(`${baseUrl}/api/shares`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

async function createShare(): Promise<Share> {
  const res = await post({ expiresAt: new Date(Date.now() + DAY).toISOString() });
  expect(res.status).toBe(201);
  return (await res.json()) as Share;
}

const getPage = async (path: string) =>
  (await (await fetch(`${baseUrl}${path}/api/events`)).json()) as EventsPage;

async function connect(path: string) {
  const socket = new WebSocket(`${baseUrl.replace('http', 'ws')}${path}/ws`);
  const messages: ServerMessage[] = [];
  const waiting: (() => void)[] = [];
  socket.on('message', (raw) => {
    messages.push(JSON.parse(raw.toString()) as ServerMessage);
    for (const wake of waiting.splice(0)) wake();
  });
  const closed = new Promise<number>((resolve) => socket.once('close', resolve));
  await new Promise<void>((resolve, reject) => {
    socket.once('open', resolve);
    socket.once('error', reject);
  });
  return {
    socket,
    messages,
    closed,
    push: (...events: GrocryEvent[]) => socket.send(JSON.stringify({ type: 'push', events })),
    async next<T extends ServerMessage['type']>(type: T) {
      for (;;) {
        const found = messages.find((m) => m.type === type);
        if (found) return found as Extract<ServerMessage, { type: T }>;
        await new Promise<void>((resolve) => waiting.push(resolve));
      }
    },
  };
}

describe('managing shares', () => {
  it('creates, lists and deletes them', async () => {
    const share = await createShare();
    expect(await (await fetch(`${baseUrl}/api/shares`)).json()).toEqual([share]);
    const info = await fetch(`${baseUrl}/share/${share.id}/api/info`);
    expect(await info.json()).toEqual({ expiresAt: share.expiresAt });
    expect(info.headers.get('X-Robots-Tag')).toContain('noindex');

    const guest = await connect(`/share/${share.id}`);
    const res = await fetch(`${baseUrl}/api/shares/${share.id}`, { method: 'DELETE' });
    expect(res.status).toBe(204);
    expect(await guest.closed).toBe(SHARE_GONE_CODE);
    expect((await fetch(`${baseUrl}/share/${share.id}/api/info`)).status).toBe(404);
    expect(await (await fetch(`${baseUrl}/api/shares`)).json()).toEqual([]);
  });

  it('needs an expiry in the future, but not too far', async () => {
    const at = (ms: number) => ({ expiresAt: new Date(Date.now() + ms).toISOString() });
    for (const body of [{}, { expiresAt: 'soon' }, at(-1000), at(400 * DAY)]) {
      expect((await post(body)).status).toBe(400);
    }
  });

  it('limits how many there are', async () => {
    for (let i = 0; i < 3; i++) await createShare();
    expect((await post({ expiresAt: new Date(Date.now() + DAY).toISOString() })).status).toBe(409);
  });
});

describe('using a share', () => {
  it('syncs its guests, apart from the main list and other shares', async () => {
    const [one, two] = [await createShare(), await createShare()];
    const main = await connect('');
    const other = await connect(`/share/${two.id}`);
    const [a, b] = [await connect(`/share/${one.id}`), await connect(`/share/${one.id}`)];

    const event = added();
    a.push(event);
    await a.next('ack');
    expect((await b.next('events')).events).toEqual([{ seq: 1, event }]);
    const mainEvent = added();
    main.push(mainEvent);
    await main.next('ack');
    // The same event in another share is not a duplicate, and its seqs start at 1 too.
    other.push(event);
    expect((await other.next('events')).events).toEqual([{ seq: 1, event }]);

    expect((await getPage(`/share/${one.id}`)).events).toEqual([{ seq: 1, event }]);
    expect((await getPage('')).events.map((s) => s.event)).toEqual([mainEvent]);
    expect(main.messages.filter((m) => m.type === 'events')).toHaveLength(1);
    expect(b.messages.filter((m) => m.type === 'events')).toHaveLength(1);
  });

  it('answers 404 for unknown shares', async () => {
    for (const id of [randomUUID(), 'nope', '..%2f..%2fapi']) {
      expect((await fetch(`${baseUrl}/share/${id}/api/info`)).status).toBe(404);
      expect((await fetch(`${baseUrl}/share/${id}/api/events`)).status).toBe(404);
      await expect(connect(`/share/${id}`)).rejects.toThrow('404');
    }
  });

  it('stops at the expiry and deletes the events', async () => {
    const share = store.shares.create(Date.now() + 300);
    const guest = await connect(`/share/${share.id}`);
    guest.push(added());
    await guest.next('ack');
    expect(await guest.closed).toBe(SHARE_GONE_CODE);
    expect((await fetch(`${baseUrl}/share/${share.id}/api/events`)).status).toBe(404);
    expect(store.shares.log(share.id, 10).since(0, 10)).toEqual([]);
  });
});

describe('limits for guests', () => {
  it('rejects events that are too large or no longer fit, and still acks known ones', async () => {
    const guest = await connect(`/share/${(await createShare()).id}`);
    const large = added('x'.repeat(3000));
    guest.push(large);
    expect(await guest.next('reject')).toMatchObject({ ids: [large.id] });

    guest.messages.length = 0;
    const events = [added(), added(), added(), added()];
    guest.push(...events);
    expect(await guest.next('reject')).toMatchObject({ ids: [events[3]?.id] });
    expect((await guest.next('ack')).ids).toEqual(events.slice(0, 3).map((e) => e.id));

    guest.messages.length = 0;
    guest.push(events[0]!);
    expect((await guest.next('ack')).ids).toEqual([events[0]?.id]);
  });

  it('limits connections and messages', async () => {
    const path = `/share/${(await createShare()).id}`;
    const [a] = [await connect(path), await connect(path)];
    expect(await (await connect(path)).closed).toBe(1013);
    for (let i = 0; i < 6; i++) a.socket.send('{"type":"ping"}');
    expect(await a.closed).toBe(1008);
  });
});

describe('the guest page', () => {
  it('serves the app from below the share only', async () => {
    const root = mkdtempSync(join(tmpdir(), 'grocry-static-'));
    const dir = join(root, 'build');
    mkdirSync(join(dir, '_app'), { recursive: true });
    writeFileSync(join(dir, '_app/start.js'), 'start');
    writeFileSync(join(dir, 'sw.js'), 'worker');
    writeFileSync(
      join(dir, 'index.html'),
      '<link rel="manifest" href="/manifest.webmanifest" /><link href="/_app/a.css" />' +
        '<script>k = { base: "" }; import("/_app/start.js")</script>',
    );
    writeFileSync(join(root, 'secret'), 'secret');
    const pages = await buildApp({ store, staticDir: dir });
    try {
      const { id } = store.shares.create(Date.now() + DAY);
      const base = `/share/${id}`;
      for (const path of ['', '/', '/add/bakery', '/sw.js']) {
        const res = await pages.inject(base + path);
        expect(res.statusCode).toBe(200);
        expect(res.headers['x-robots-tag']).toContain('noindex');
        expect(res.body).toBe(
          `<link href="${base}/_app/a.css" />` +
            `<script>k = { base: "${base}" }; import("${base}/_app/start.js")</script>`,
        );
      }
      expect((await pages.inject(`${base}/_app/start.js`)).body).toBe('start');

      // A new build while the server runs, as in development.
      rmSync(join(dir, '_app/start.js'));
      writeFileSync(join(dir, '_app/new.js'), 'new');
      writeFileSync(
        join(dir, 'index.html'),
        '<script>k = { base: "" }; import("/_app/new.js")</script>',
      );
      expect((await pages.inject(base)).body).toContain(`import("${base}/_app/new.js")`);
      expect((await pages.inject(`${base}/_app/new.js`)).body).toBe('new');
      expect((await pages.inject(`${base}/_app/start.js`)).statusCode).toBe(404);
      for (const path of [
        '/..%2fsecret',
        '/%2e%2e/secret',
        '/_app/..%5c..%5csecret',
        '/_app/%00',
      ]) {
        expect((await pages.inject(base + path)).body).not.toBe('secret');
      }

      const gone = await pages.inject(`/share/${randomUUID()}`);
      expect(gone.statusCode).toBe(404);
      expect(gone.body).toContain('<script>');
      const missing = ['/_app/old.js', '/api/shares', '/api/nope', '/ws'].map((p) => base + p);
      for (const url of [...missing, '/share', '/share/', '/share/%22x', '/share/%22x/add']) {
        const res = await pages.inject(url);
        expect(res.statusCode).toBe(404);
        expect(res.body).not.toContain('<script>');
      }
    } finally {
      await pages.close();
      rmSync(root, { recursive: true, force: true });
    }
  });
});

describe('deleting from disk', () => {
  it('leaves nothing behind in the database files', () => {
    const dir = mkdtempSync(join(tmpdir(), 'grocry-shares-'));
    const onDisk = () =>
      readdirSync(dir).some((file) => readFileSync(join(dir, file)).includes('secret-marker'));
    const disk = openEventStore(join(dir, 'test.sqlite'));
    try {
      const share = disk.shares.create(Date.now() + DAY);
      disk.shares.log(share.id, 10).insert([added('secret-marker')]);
      expect(onDisk()).toBe(true);
      disk.shares.delete(share.id);
      expect(onDisk()).toBe(false);
    } finally {
      disk.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
