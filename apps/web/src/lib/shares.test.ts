import { buildApp } from '@grocry/server/app';
import { openEventStore, type EventStore } from '@grocry/server/db';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ShareApi, dateRange, endOfDay, expiryAfter } from './shares.js';

let store: EventStore;
let app: Awaited<ReturnType<typeof buildApp>>;
let origin: string;
let api: ShareApi;

beforeEach(async () => {
  store = openEventStore(':memory:');
  app = await buildApp({ store });
  origin = await app.listen({ host: '127.0.0.1', port: 0 });
  api = new ShareApi(origin);
});

afterEach(async () => {
  vi.unstubAllGlobals();
  await app.close();
  store.close();
});

describe('ShareApi', () => {
  it('creates, lists and deletes shares', async () => {
    const expiresAt = expiryAfter(7);
    const share = await api.create(expiresAt);
    expect(share.expiresAt).toBe(expiresAt.toISOString());
    expect(api.url(share)).toBe(`${origin}/share/${share.id}`);
    expect((await fetch(`${api.url(share)}/api/info`)).status).toBe(200);
    expect(await api.list()).toEqual([share]);
    await api.delete(share.id);
    expect(await api.list()).toEqual([]);
  });

  it("passes on the server's message", async () => {
    await expect(api.create(new Date(0))).rejects.toThrow('The expiry must be within');
  });

  it('explains when the server is away or the proxy wants a login', async () => {
    await expect(new ShareApi('http://127.0.0.1:1').list()).rejects.toThrow('need a connection');
    for (const status of [200, 401]) {
      const page = new Response('<form>', { status, headers: { 'Content-Type': 'text/html' } });
      vi.stubGlobal('fetch', async () => page);
      await expect(api.list()).rejects.toThrow('log in again');
    }
  });
});

describe('expiry dates', () => {
  it('lasts until the end of the chosen day', () => {
    expect(endOfDay('2027-01-31')).toEqual(new Date(2027, 0, 31, 23, 59, 59));
    expect(endOfDay('')).toBeNull();
  });

  it('offers only days the server accepts', async () => {
    const { min, max } = dateRange();
    for (const day of [min, max]) await api.create(endOfDay(day)!);
    expect(await api.list()).toHaveLength(2);
  });
});
