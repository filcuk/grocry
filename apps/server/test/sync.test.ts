import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import {
  DEFAULT_LIST_ID,
  HlcClock,
  listItems,
  mergeEvents,
  reduce,
  seedItems,
  type EventsPage,
  type GrocryEvent,
  type ServerMessage,
  type StoredEvent,
} from '@grocry/shared';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { WebSocket } from 'ws';
import { buildApp } from '../src/app.js';
import { openEventStore, type EventStore } from '../src/db.js';

type App = Awaited<ReturnType<typeof buildApp>>;

let store: EventStore;
let app: App;
let baseUrl: string;

beforeEach(async () => {
  store = openEventStore(':memory:');
  app = await buildApp({ store });
  baseUrl = await app.listen({ host: '127.0.0.1', port: 0 });
});

afterEach(async () => {
  await app.close();
  store.close();
});

/** Minimal sync client: keeps every event it has seen. */
class TestClient {
  readonly clock: HlcClock;
  readonly seen = new Map<string, StoredEvent>();
  readonly messages: ServerMessage[] = [];
  private waiters: { test: (m: ServerMessage) => boolean; resolve: (m: ServerMessage) => void }[] =
    [];

  private constructor(
    readonly id: string,
    private readonly socket: WebSocket,
  ) {
    this.clock = new HlcClock(id);
    socket.on('message', (raw) => {
      const message = JSON.parse(raw.toString()) as ServerMessage;
      this.messages.push(message);
      if (message.type === 'events') {
        for (const stored of message.events) {
          this.seen.set(stored.event.id, stored);
          this.clock.receive(stored.event.ts);
        }
      }
      this.waiters = this.waiters.filter((w) => !(w.test(message) && (w.resolve(message), true)));
    });
  }

  static async connect(id: string): Promise<TestClient> {
    const socket = new WebSocket(`${baseUrl.replace('http', 'ws')}/ws`);
    await new Promise<void>((resolve, reject) => {
      socket.once('open', resolve);
      socket.once('error', reject);
    });
    return new TestClient(id, socket);
  }

  event(type: GrocryEvent['type'], itemId: string, payload: object = {}): GrocryEvent {
    return {
      id: randomUUID(),
      type,
      listId: DEFAULT_LIST_ID,
      itemId,
      payload,
      ts: this.clock.now(),
      clientId: this.id,
    } as GrocryEvent;
  }

  next(test: (m: ServerMessage) => boolean): Promise<ServerMessage> {
    const existing = this.messages.find(test);
    if (existing) return Promise.resolve(existing);
    return new Promise((resolve) => this.waiters.push({ test, resolve }));
  }

  send(raw: unknown) {
    this.socket.send(typeof raw === 'string' ? raw : JSON.stringify(raw));
  }

  async push(...events: GrocryEvent[]) {
    this.send({ type: 'push', events });
    const ids = new Set(events.map((e) => e.id));
    await this.next((m) => m.type === 'ack' && m.ids.some((id) => ids.has(id)));
  }

  waitForSeen(count: number): Promise<void> {
    return new Promise((resolve) => {
      const check = () => (this.seen.size >= count ? resolve() : setTimeout(check, 5));
      check();
    });
  }

  close() {
    this.socket.close();
  }
}

const events = (c: TestClient) => [...c.seen.values()].map((s) => s.event);

async function getEvents(query: string): Promise<EventsPage> {
  const res = await fetch(`${baseUrl}/api/events${query}`);
  expect(res.status).toBe(200);
  return (await res.json()) as EventsPage;
}

describe('sync between two WebSocket clients', () => {
  it('converges to identical state', async () => {
    const a = await TestClient.connect('alice');
    const b = await TestClient.connect('bob');

    await Promise.all([
      a.push(
        a.event('list.item_added', 'bakery.pastry.danish'),
        a.event('item.created', 'custom.oat-milk', {
          title: 'Oat milk',
          path: ['dairy-eggs', 'milk'],
        }),
      ),
      b.push(
        b.event('list.item_added', 'tins-jars.tinned-veg.baked-beans'),
        b.event('item.updated', 'bakery.pastry.danish', { hint: 'Apricot' }),
      ),
    ]);
    await a.push(a.event('list.item_added', 'custom.oat-milk'));
    await b.push(b.event('list.item_checked', 'tins-jars.tinned-veg.baked-beans'));

    await Promise.all([a.waitForSeen(6), b.waitForSeen(6)]);
    const stateA = reduce(events(a), seedItems);
    const stateB = reduce(events(b), seedItems);
    expect(stateA).toEqual(stateB);
    expect(listItems(stateA, DEFAULT_LIST_ID).map((e) => e.itemId)).toEqual([
      'bakery.pastry.danish',
      'custom.oat-milk',
    ]);
    expect(stateA.items.get('bakery.pastry.danish')?.hint).toBe('Apricot');

    a.close();
    b.close();
  });

  it('assigns strictly increasing seq numbers and broadcasts them to everyone', async () => {
    const a = await TestClient.connect('alice');
    const b = await TestClient.connect('bob');
    for (let i = 0; i < 5; i++)
      await (i % 2 ? b : a).push((i % 2 ? b : a).event('list.item_added', `x.y.${i}`));
    await Promise.all([a.waitForSeen(5), b.waitForSeen(5)]);
    const seqs = [...a.seen.values()].map((s) => s.seq).sort((x, y) => x - y);
    expect(seqs).toEqual([1, 2, 3, 4, 5]);
    expect([...b.seen.values()].map((s) => s.seq).sort((x, y) => x - y)).toEqual(seqs);
    a.close();
    b.close();
  });

  it('stores duplicates once but still acks them', async () => {
    const a = await TestClient.connect('alice');
    const e = a.event('list.item_added', 'bakery.pastry.danish');
    await a.push(e);
    a.messages.length = 0;
    await a.push(e, e);
    expect(a.messages.filter((m) => m.type === 'events')).toEqual([]);
    expect(store.lastSeq()).toBe(1);
    a.close();
  });

  it('rejects invalid events without blocking valid ones', async () => {
    const a = await TestClient.connect('alice');
    const good = a.event('list.item_added', 'bakery.pastry.danish');
    const bad = { ...a.event('list.item_added', 'bakery.pastry.danish'), ts: 'nope' };
    a.send({ type: 'push', events: [bad, good] });
    const reject = await a.next((m) => m.type === 'reject');
    expect(reject).toMatchObject({ ids: [bad.id] });
    await a.next((m) => m.type === 'ack');
    expect(store.since(0, 10).map((s) => s.event.id)).toEqual([good.id]);
    a.close();
  });

  it('answers pings from one client only to that client', async () => {
    const [a, b] = [await TestClient.connect('a'), await TestClient.connect('b')];
    a.send({ type: 'ping' });
    await a.next((m) => m.type === 'pong');
    expect(a.messages).toEqual([{ type: 'pong' }]);
    expect(b.messages).toEqual([]);
    a.close();
    b.close();
  });

  it('answers malformed messages with an error', async () => {
    const a = await TestClient.connect('alice');
    a.send('not json');
    expect(await a.next((m) => m.type === 'error')).toMatchObject({ reason: 'Invalid JSON' });
    a.messages.length = 0;
    a.send({ type: 'subscribe' });
    expect(await a.next((m) => m.type === 'error')).toMatchObject({ reason: 'Invalid message' });
    a.close();
  });
});

describe('GET /api/events', () => {
  it('returns the catch-up range after a given seq', async () => {
    const a = await TestClient.connect('alice');
    const pushed = Array.from({ length: 5 }, (_, i) => a.event('list.item_added', `x.y.${i}`));
    await a.push(...pushed);

    const all = await getEvents('?since=0');
    expect(all.events.map((s) => s.seq)).toEqual([1, 2, 3, 4, 5]);
    expect(all.events.map((s) => s.event)).toEqual(pushed);
    expect(all).toMatchObject({ lastSeq: 5, hasMore: false });

    const tail = await getEvents('?since=3');
    expect(tail.events.map((s) => s.seq)).toEqual([4, 5]);

    const empty = await getEvents('?since=5');
    expect(empty).toEqual({ events: [], lastSeq: 5, hasMore: false });
    a.close();
  });

  it('pages with limit and hasMore', async () => {
    const a = await TestClient.connect('alice');
    await a.push(...Array.from({ length: 5 }, (_, i) => a.event('list.item_added', `x.y.${i}`)));
    const first = await getEvents('?since=0&limit=2');
    expect(first).toMatchObject({ lastSeq: 2, hasMore: true });
    const second = await getEvents(`?since=${first.lastSeq}&limit=2`);
    expect(second).toMatchObject({ lastSeq: 4, hasMore: true });
    const third = await getEvents(`?since=${second.lastSeq}&limit=2`);
    expect(third).toMatchObject({ lastSeq: 5, hasMore: false });
    a.close();
  });

  it('lets a late client catch up to the same state', async () => {
    const a = await TestClient.connect('alice');
    await a.push(
      a.event('list.item_added', 'bakery.pastry.danish'),
      a.event('list.item_added', 'tins-jars.tinned-veg.baked-beans'),
    );
    await a.push(a.event('list.item_checked', 'bakery.pastry.danish'));
    await a.waitForSeen(3);

    const page = await getEvents('?since=0');
    const late = reduce(mergeEvents(page.events.map((s) => s.event)), seedItems);
    expect(late).toEqual(reduce(events(a), seedItems));
    a.close();
  });

  it('rejects invalid queries', async () => {
    expect((await fetch(`${baseUrl}/api/events?since=-1`)).status).toBe(400);
    expect((await fetch(`${baseUrl}/api/events?limit=abc`)).status).toBe(400);
  });
});

describe('health and static files', () => {
  it('reports health', async () => {
    const res = await fetch(`${baseUrl}/healthz`);
    expect(await res.json()).toEqual({ ok: true, lastSeq: 0 });
  });

  it('serves the web build with an SPA fallback', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'grocry-static-'));
    writeFileSync(join(dir, 'index.html'), '<!doctype html><title>Grocry</title>');
    writeFileSync(join(dir, 'app.js'), 'console.log(1)');
    const staticStore = openEventStore(':memory:');
    const staticApp = await buildApp({ store: staticStore, staticDir: dir });
    try {
      expect((await staticApp.inject('/app.js')).body).toBe('console.log(1)');
      expect((await staticApp.inject('/list/deep/link')).body).toContain('<title>Grocry</title>');
      expect((await staticApp.inject('/api/nope')).statusCode).toBe(404);
    } finally {
      await staticApp.close();
      staticStore.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('event store', () => {
  it('persists across reopen', () => {
    const dir = mkdtempSync(join(tmpdir(), 'grocry-db-'));
    const file = join(dir, 'test.sqlite');
    try {
      const clock = new HlcClock('a');
      const e = {
        id: randomUUID(),
        type: 'list.item_added',
        listId: DEFAULT_LIST_ID,
        itemId: 'bakery.pastry.danish',
        payload: {},
        ts: clock.now(),
        clientId: 'a',
      } as GrocryEvent;
      const first = openEventStore(file);
      expect(first.insert([e]).stored).toEqual([{ seq: 1, event: e }]);
      first.close();
      const second = openEventStore(file);
      expect(second.since(0, 10)).toEqual([{ seq: 1, event: e }]);
      expect(second.insert([e]).stored).toEqual([]);
      second.close();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
