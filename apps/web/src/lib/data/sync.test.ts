import { connect, createServer, type Socket } from 'node:net';
import { buildApp } from '@grocry/server/app';
import { openEventStore, type EventStore } from '@grocry/server/db';
import {
  DEFAULT_LIST_ID,
  completedItems,
  isOneOff,
  listItems,
  reduce,
  seedItems,
  type GrocryEvent,
  type State,
} from '@grocry/shared';
import { get } from 'svelte/store';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createActions } from './actions.js';
import { GrocryDB } from './db.js';
import { loadedStore, stateStore } from './store.js';
import { SyncClient, type SyncOptions, type SyncStatus } from './sync.js';

type App = Awaited<ReturnType<typeof buildApp>>;

let store: EventStore;
let app: App;
let baseUrl: string;
let port: number;
const clients: SyncClient[] = [];

async function startServer(listenPort = 0) {
  app = await buildApp({ store, pingIntervalMs: 60_000 });
  baseUrl = await app.listen({ host: '127.0.0.1', port: listenPort });
  port = Number(new URL(baseUrl).port);
}

beforeEach(async () => {
  store = openEventStore(':memory:');
  await startServer();
});

afterEach(async () => {
  for (const c of clients.splice(0)) c.stop();
  await app.close();
  store.close();
});

function newDb() {
  return new GrocryDB(`test-${crypto.randomUUID()}`);
}

async function newClient(db = newDb(), start = true, options: Partial<SyncOptions> = {}) {
  const statuses: SyncStatus[] = [];
  const sync = await SyncClient.create({
    db,
    baseUrl,
    initialBackoffMs: 10,
    maxBackoffMs: 50,
    onStatus: (s) => statuses.push(s),
    ...options,
  });
  clients.push(sync);
  if (start) sync.start();
  return { db, sync, actions: createActions(sync), statuses };
}

async function until(check: () => boolean | Promise<boolean>, timeoutMs = 3000) {
  const deadline = Date.now() + timeoutMs;
  while (!(await check())) {
    if (Date.now() > deadline) throw new Error('Timed out waiting for condition');
    await new Promise((r) => setTimeout(r, 10));
  }
}

const localState = async (db: GrocryDB): Promise<State> =>
  reduce(await db.events.toArray(), seedItems);
const listIds = (s: State) => listItems(s, DEFAULT_LIST_ID).map((e) => e.itemId);

describe('SyncClient', () => {
  it('keeps a stable client id per database', async () => {
    const db = newDb();
    const first = await newClient(db, false);
    const second = await newClient(db, false);
    expect(second.sync.clientId).toBe(first.sync.clientId);
  });

  it('syncs changes between two clients', async () => {
    const a = await newClient();
    const b = await newClient();
    await until(() => a.sync.status === 'online' && b.sync.status === 'online');

    await a.actions.addToList('bakery.pastry.danish');
    await b.actions.addToList('tins-jars.tinned-veg.baked-beans');
    await a.actions.updateItem('bakery.pastry.danish', { hint: 'Apricot' });

    await until(async () => (await b.db.events.count()) === 3 && (await a.db.events.count()) === 3);
    const [stateA, stateB] = await Promise.all([localState(a.db), localState(b.db)]);
    expect(stateA).toEqual(stateB);
    expect(listIds(stateA)).toEqual(['bakery.pastry.danish', 'tins-jars.tinned-veg.baked-beans']);
    await until(async () => (await a.sync.pendingCount()) === 0);
    expect(await a.db.getMeta('lastSeq')).toBe(3);
  });

  it('queues changes offline and sends them on start', async () => {
    const a = await newClient(undefined, false);
    await a.actions.addToList('bakery.pastry.danish');
    const created = await a.actions.createItem({ title: 'Oat milk', path: ['dairy-eggs', 'milk'] });
    expect(await a.sync.pendingCount()).toBe(2);
    expect(store.lastSeq()).toBe(0);

    a.sync.start();
    await until(async () => (await a.sync.pendingCount()) === 0);
    expect(store.since(0, 10).map((s) => s.event.id)).toContain(created.id);
  });

  it('survives a reload with a pending outbox', async () => {
    const db = newDb();
    const first = await newClient(db, false);
    await first.actions.addToList('bakery.pastry.danish');
    first.sync.stop();

    const reloaded = await newClient(db);
    await until(async () => (await reloaded.sync.pendingCount()) === 0);
    expect(store.lastSeq()).toBe(1);
  });

  it('catches up on events made before it connected', async () => {
    const a = await newClient();
    for (let i = 0; i < 3; i++) await a.actions.addToList(seedItems[i]!.id);
    await until(() => store.lastSeq() === 3);

    const late = await newClient();
    await until(async () => (await late.db.getMeta('lastSeq')) === 3);
    expect(await localState(late.db)).toEqual(await localState(a.db));
  });

  it('reconnects with backoff after the server restarts', async () => {
    const a = await newClient();
    const b = await newClient();
    await until(() => a.sync.status === 'online' && b.sync.status === 'online');

    await app.close();
    await until(() => a.sync.status !== 'online');
    await a.actions.addToList('bakery.pastry.danish');

    await startServer(port);
    await until(async () => (await b.db.events.count()) === 1, 5000);
    expect(a.statuses).toContain('connecting');
    expect(await a.sync.pendingCount()).toBe(0);
  });

  it('syncs check-offs and history clears to other devices', async () => {
    const a = await newClient();
    const b = await newClient();
    await until(() => a.sync.status === 'online' && b.sync.status === 'online');
    const completedOnB = async () =>
      completedItems(await localState(b.db), DEFAULT_LIST_ID).map((c) => c.itemId);

    await a.actions.addToList('bakery.pastry.danish');
    await a.actions.checkOff('bakery.pastry.danish');
    await until(async () => (await completedOnB()).length === 1);

    const cleared = await b.actions.clearHistory();
    expect(cleared).not.toHaveProperty('itemId');
    await until(async () => (await a.db.events.get(cleared.id)) !== undefined);
    expect(completedItems(await localState(a.db), DEFAULT_LIST_ID)).toEqual([]);
    expect(await completedOnB()).toEqual([]);
    expect(store.since(0, 10).at(-1)?.event.type).toBe('list.history_cleared');
  });

  it('keeps every check-off with its time after the history is cleared', async () => {
    const a = await newClient();
    const checks = [];
    for (let i = 0; i < 2; i++) {
      await a.actions.addToList('bakery.pastry.danish');
      checks.push(await a.actions.checkOff('bakery.pastry.danish'));
    }
    await a.actions.clearHistory();
    await until(async () => (await a.sync.pendingCount()) === 0);

    const kept = (events: GrocryEvent[]) =>
      events
        .filter((e) => e.type === 'list.item_checked')
        .map((e) => e.ts)
        .sort();
    const times = checks.map((e) => e.ts);
    expect(kept(await a.db.events.toArray())).toEqual(times);
    expect(kept(store.since(0, 100).map((s) => s.event))).toEqual(times);
  });

  it('syncs restored and purged items to other devices', async () => {
    const a = await newClient();
    const b = await newClient();
    await until(() => a.sync.status === 'online' && b.sync.status === 'online');
    const id = 'bakery.pastry.danish';
    const onB = async () => (await localState(b.db)).items.get(id);

    await a.actions.deleteItem(id);
    await until(async () => (await onB())?.deleted === true);
    await a.actions.restoreItem(id);
    await until(async () => (await onB())?.deleted === false);
    await a.actions.purgeItem(id);
    await until(async () => (await onB())?.purged === true);
    expect(await localState(b.db)).toEqual(await localState(a.db));
  });

  it('drops events the server rejects', async () => {
    const a = await newClient(undefined, false);
    const bad = await a.actions.addToList('bakery.pastry.danish');
    // Corrupt the stored copy so the server will reject it.
    const corrupt = { ...bad, ts: 'not-a-clock' };
    await a.db.events.put(corrupt);
    await a.db.outbox.put(corrupt);

    a.sync.start();
    await until(async () => (await a.sync.pendingCount()) === 0);
    expect(await a.db.events.get(bad.id)).toBeUndefined();
    expect(store.lastSeq()).toBe(0);
  });

  it('takes a one-off item through the list and the completed items', async () => {
    const a = await newClient();
    const b = await newClient();
    const { itemId } = await a.actions.addOneOff('  Birthday candles ');
    await until(async () => listIds(await localState(b.db)).includes(itemId));
    const item = (await localState(b.db)).items.get(itemId)!;
    expect(item.title).toBe('Birthday candles');
    expect(isOneOff(item)).toBe(true);

    await b.actions.checkOff(itemId);
    const done = completedItems(await localState(b.db), DEFAULT_LIST_ID);
    expect(done.map((e) => e.itemId)).toEqual([itemId]);
    await b.actions.addToList(itemId);
    expect(listIds(await localState(b.db))).toEqual([itemId]);

    await expect(a.actions.addOneOff('  ')).rejects.toThrow();
  });

  it('rejects unknown catalogue paths locally', async () => {
    const a = await newClient(undefined, false);
    await expect(a.actions.createItem({ title: 'X', path: ['nope', 'nope'] })).rejects.toThrow(
      /Unknown catalogue path/,
    );
    await expect(a.actions.updateItem('bakery.pastry.danish', { title: '' })).rejects.toThrow();
    expect(await a.db.events.count()).toBe(0);
  });
});

describe('connection loss', () => {
  /** Forwards to the server. While frozen, connections stay open but carry nothing. */
  async function freezableProxy() {
    const sockets = new Set<Socket>();
    const proxy = { frozen: false, url: '', close: () => {} };
    const track = (socket: Socket) => {
      sockets.add(socket);
      socket.on('error', () => {});
    };
    const server = createServer((inbound) => {
      const outbound = connect(port, '127.0.0.1');
      track(inbound);
      track(outbound);
      inbound.on('data', (chunk) => proxy.frozen || outbound.write(chunk));
      outbound.on('data', (chunk) => proxy.frozen || inbound.write(chunk));
      inbound.on('close', () => outbound.destroy());
      outbound.on('close', () => inbound.destroy());
    });
    await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('No proxy port');
    proxy.url = `http://127.0.0.1:${address.port}`;
    proxy.close = () => {
      for (const socket of sockets) socket.destroy();
      server.close();
    };
    return proxy;
  }

  it('notices a connection that goes silent without closing, and recovers', async () => {
    const proxy = await freezableProxy();
    let attempts = 0;
    const CountingWebSocket = new Proxy(WebSocket, {
      construct: (Target, [url]: [string]) => {
        attempts++;
        return new Target(url);
      },
    });
    try {
      const a = await newClient(undefined, true, {
        WebSocket: CountingWebSocket,
        baseUrl: proxy.url,
        heartbeatMs: 30,
        heartbeatTimeoutMs: 200,
        connectTimeoutMs: 200,
      });
      await until(() => a.sync.status === 'online');

      proxy.frozen = true;
      await until(() => a.sync.status !== 'online');
      await a.actions.addToList('bakery.pastry.danish');
      // An attempt that never completes is given up as well.
      const before = attempts;
      await until(() => attempts >= before + 2);
      expect(await a.sync.pendingCount()).toBe(1);

      proxy.frozen = false;
      await until(async () => (await a.sync.pendingCount()) === 0);
      expect(a.sync.status).toBe('online');
      expect(store.lastSeq()).toBe(1);
      // Retries in the background don't make the status flicker.
      expect(a.statuses).toEqual(['connecting', 'online', 'offline', 'online']);
    } finally {
      for (const c of clients) c.stop();
      proxy.close();
    }
  });

  it('stays connected while the server answers pings', async () => {
    const a = await newClient(undefined, true, { heartbeatMs: 20, heartbeatTimeoutMs: 500 });
    await until(() => a.sync.status === 'online');
    await new Promise((r) => setTimeout(r, 800));
    expect(a.statuses).toEqual(['connecting', 'online']);
  });

  it('goes offline on the browser event and syncs when back online', async () => {
    const fakeWindow = new EventTarget();
    vi.stubGlobal('window', fakeWindow);
    vi.stubGlobal('document', new EventTarget());
    try {
      const a = await newClient(undefined, true, {
        initialBackoffMs: 60_000,
        maxBackoffMs: 60_000,
      });
      await until(() => a.sync.status === 'online');

      fakeWindow.dispatchEvent(new Event('offline'));
      expect(a.sync.status).toBe('offline');
      await a.actions.addToList('bakery.pastry.danish');
      expect(await a.sync.pendingCount()).toBe(1);

      fakeWindow.dispatchEvent(new Event('online'));
      await until(async () => (await a.sync.pendingCount()) === 0);
      expect(store.lastSeq()).toBe(1);
      a.sync.stop();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe('coming back online during a connection attempt', () => {
  it('replaces an attempt that hangs since the network was down', async () => {
    const fakeWindow = new EventTarget();
    vi.stubGlobal('window', fakeWindow);
    vi.stubGlobal('document', new EventTarget());
    // The first attempt never completes, as when the network drops its packets.
    let attempts = 0;
    const HangsOnce = new Proxy(WebSocket, {
      construct: (Target, [url]: [string]) =>
        ++attempts === 1
          ? ({ readyState: 0, CONNECTING: 0, OPEN: 1, close: () => {} } as WebSocket)
          : new Target(url),
    });
    try {
      const a = await newClient(undefined, true, {
        WebSocket: HangsOnce,
        initialBackoffMs: 60_000,
        maxBackoffMs: 60_000,
        connectTimeoutMs: 60_000,
      });
      expect(a.sync.status).toBe('connecting');

      fakeWindow.dispatchEvent(new Event('online'));
      await until(() => a.sync.status === 'online');
      expect(attempts).toBe(2);
      a.sync.stop();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe('stores', () => {
  it('derive list state from the local log', async () => {
    const a = await newClient(undefined, false);
    const state = stateStore(a.db);
    const stopState = state.subscribe(() => {});

    await a.actions.addToList('bakery.pastry.danish');
    await a.actions.addToList('tins-jars.tinned-veg.baked-beans');
    await a.actions.checkOff('bakery.pastry.danish');
    await until(() => listIds(get(state)).length === 1);
    expect(listIds(get(state))).toEqual(['tins-jars.tinned-veg.baked-beans']);
    stopState();
  });

  it('report loaded only once saved edits are in the state', async () => {
    const a = await newClient(undefined, false);
    await a.actions.updateItem('bakery.pastry.danish', { colors: ['#3f9a3f'] });
    const state = stateStore(a.db);
    const seen: [boolean, string | undefined][] = [];
    const stop = loadedStore(state).subscribe((loaded) => {
      seen.push([loaded, get(state).items.get('bakery.pastry.danish')?.colors[0]]);
    });
    await until(() => seen.length === 2);
    stop();
    expect(seen[0]![0]).toBe(false);
    expect(seen[1]).toEqual([true, '#3f9a3f']);
  });
});

describe('temporary shares', () => {
  const newShare = () => store.shares.create(Date.now() + 60_000).id;
  const guest = async (id: string, onGone: () => void) =>
    newClient(undefined, true, { baseUrl: `${baseUrl}/share/${id}/`, onGone });

  it('syncs guests without touching the main list', async () => {
    const id = newShare();
    const main = await newClient();
    const [a, b] = [await guest(id, () => {}), await guest(id, () => {})];
    await a.actions.addOneOff('Candles');
    await until(async () => (await b.db.events.count()) === 2);
    expect(await b.db.getMeta('lastSeq')).toBe(2);
    expect(await main.db.events.count()).toBe(0);
    expect(store.lastSeq()).toBe(0);
  });

  it('stops when the share is deleted, or was gone already', async () => {
    const id = newShare();
    const onGone = vi.fn();
    const open = await guest(id, onGone);
    await until(() => open.sync.status === 'online');
    await app.inject({ method: 'DELETE', url: `/api/shares/${id}` });
    await until(() => onGone.mock.calls.length === 1);
    expect(open.sync.status).toBe('offline');

    const late = vi.fn();
    await guest(id, late);
    await until(() => late.mock.calls.length === 1);
  });

  it('keeps trying when only the server is away', async () => {
    const id = newShare();
    const onGone = vi.fn();
    const a = await guest(id, onGone);
    await until(() => a.sync.status === 'online');
    await app.close();
    await until(() => a.sync.status === 'offline');
    await a.actions.addToList('bakery.pastry.danish');
    await startServer(port);
    await until(async () => (await a.sync.pendingCount()) === 0);
    expect(onGone).not.toHaveBeenCalled();
  });
});
