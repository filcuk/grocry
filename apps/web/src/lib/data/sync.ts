import {
  DEFAULT_LIST_ID,
  HlcClock,
  MAX_PUSH_BATCH,
  SHARE_GONE_CODE,
  grocryEvent,
  type ClientMessage,
  type EventOf,
  type EventsPage,
  type GrocryEvent,
  type ItemEventType,
  type ListEventType,
  type ServerMessage,
  type ShareGone,
  type StoredEvent,
} from '@grocry/shared';
import type { GrocryDB } from './db.js';

/**
 * `connecting` is only reported on start and when the network may be back.
 * Background retries stay `offline`, so the status doesn't flicker.
 */
export type SyncStatus = 'offline' | 'connecting' | 'online';

export interface SyncOptions {
  db: GrocryDB;
  /** Where the server's API is, e.g. `https://grocry.example` or a share's address there. */
  baseUrl: string;
  WebSocket?: typeof WebSocket;
  fetch?: typeof fetch;
  initialBackoffMs?: number;
  maxBackoffMs?: number;
  /** How often to check that an open connection is still alive. */
  heartbeatMs?: number;
  /** How long to wait for any reply to a check before dropping the connection. */
  heartbeatTimeoutMs?: number;
  /** How long a connection attempt may take. */
  connectTimeoutMs?: number;
  onStatus?: (status: SyncStatus) => void;
  /** For shares: called once the server says it no longer exists. The client has stopped. */
  onGone?: () => void;
}

/**
 * Sync client (GRCY-05).
 *
 * Every local change is written to `events` and `outbox` in one transaction,
 * then pushed over WebSocket. The outbox is only cleared on server ack, so
 * changes made offline survive reloads and are sent on reconnect.
 * `lastSeq` only advances over contiguous server seqs, so a dropped
 * connection can never leave a gap.
 *
 * A lost network often leaves the socket open without an error, so the client
 * also pings the server and drops the connection when nothing comes back.
 */
export class SyncClient {
  readonly clientId: string;
  status: SyncStatus = 'offline';

  private readonly db: GrocryDB;
  private readonly baseUrl: string;
  private readonly WS: typeof WebSocket;
  private readonly fetchFn: typeof fetch;
  private readonly initialBackoffMs: number;
  private readonly maxBackoffMs: number;
  private readonly heartbeatMs: number;
  private readonly heartbeatTimeoutMs: number;
  private readonly connectTimeoutMs: number;
  private readonly onStatus: ((status: SyncStatus) => void) | undefined;
  private readonly onGone: (() => void) | undefined;
  private readonly clock: HlcClock;

  private socket: WebSocket | null = null;
  private stopped = true;
  private attempt = 0;
  private reconnectTimer: ReturnType<typeof setTimeout> | undefined;
  private heartbeatTimer: ReturnType<typeof setInterval> | undefined;
  /** Runs while connecting or waiting for a ping reply; drops the connection. */
  private deadline: ReturnType<typeof setTimeout> | undefined;
  /** Aborts HTTP requests that belong to the current connection. */
  private connectionAbort = new AbortController();
  /** Outbox ids already sent on the current socket. */
  private inFlight = new Set<string>();
  private catchUpRunning: Promise<void> | null = null;
  private catchUpAgain = false;
  private detachListeners: (() => void) | undefined;

  private constructor(options: SyncOptions, clientId: string, lastHlc: string | undefined) {
    this.db = options.db;
    this.baseUrl = options.baseUrl.replace(/\/$/, '');
    this.WS = options.WebSocket ?? globalThis.WebSocket;
    this.fetchFn = options.fetch ?? globalThis.fetch.bind(globalThis);
    this.initialBackoffMs = options.initialBackoffMs ?? 1000;
    this.maxBackoffMs = options.maxBackoffMs ?? 10_000;
    this.heartbeatMs = options.heartbeatMs ?? 15_000;
    this.heartbeatTimeoutMs = options.heartbeatTimeoutMs ?? 5000;
    this.connectTimeoutMs = options.connectTimeoutMs ?? 10_000;
    this.onStatus = options.onStatus;
    this.onGone = options.onGone;
    this.clientId = clientId;
    this.clock = new HlcClock(clientId, Date.now, lastHlc);
  }

  static async create(options: SyncOptions): Promise<SyncClient> {
    const { db } = options;
    let clientId = await db.getMeta<string>('clientId');
    if (!clientId) {
      clientId = crypto.randomUUID();
      await db.setMeta('clientId', clientId);
    }
    return new SyncClient(options, clientId, await db.getMeta<string>('hlc'));
  }

  /** Record a change to one item and push it when connected. */
  emit<T extends ItemEventType>(
    type: T,
    itemId: string,
    payload: EventOf<T>['payload'],
    listId: string = DEFAULT_LIST_ID,
  ): Promise<EventOf<T>> {
    // `record` validates with zod, so the event matches `type`.
    return this.record({ type, listId, itemId, payload }) as Promise<EventOf<T>>;
  }

  /** Record a change to a whole list (no item) and push it when connected. */
  emitListEvent<T extends ListEventType>(
    type: T,
    payload: EventOf<T>['payload'],
    listId: string = DEFAULT_LIST_ID,
  ): Promise<EventOf<T>> {
    return this.record({ type, listId, payload }) as Promise<EventOf<T>>;
  }

  private async record(fields: {
    type: string;
    listId: string;
    itemId?: string;
    payload: unknown;
  }): Promise<GrocryEvent> {
    const event = grocryEvent.parse({
      id: crypto.randomUUID(),
      ...fields,
      ts: this.clock.now(),
      clientId: this.clientId,
    });
    const { db } = this;
    await db.transaction('rw', db.events, db.outbox, db.meta, async () => {
      await db.events.put(event);
      await db.outbox.put(event);
      await db.meta.put({ key: 'hlc', value: this.clock.last });
    });
    void this.flush();
    return event;
  }

  start(): void {
    if (!this.stopped) return;
    this.stopped = false;
    this.attachListeners();
    this.connect();
  }

  stop(): void {
    this.stopped = true;
    this.detachListeners?.();
    this.detachListeners = undefined;
    clearTimeout(this.reconnectTimer);
    this.dropConnection();
  }

  /**
   * Skip the backoff wait, e.g. when the browser comes back online. If there
   * is a connection already, check that it still works. An unfinished attempt is
   * replaced: started without a network, it may hang until it times out.
   */
  reconnectNow(): void {
    if (this.stopped) return;
    if (this.socket && this.socket.readyState !== this.socket.CONNECTING) {
      this.checkConnection();
      return;
    }
    this.dropConnection();
    clearTimeout(this.reconnectTimer);
    this.attempt = 0;
    this.connect();
  }

  async pendingCount(): Promise<number> {
    return this.db.outbox.count();
  }

  private connect(background = false): void {
    if (this.stopped) return;
    if (!background) this.setStatus('connecting');
    const socket = new this.WS(`${this.baseUrl.replace(/^http/, 'ws')}/ws`);
    this.socket = socket;
    this.inFlight = new Set();
    this.connectionAbort = new AbortController();
    this.setDeadline(this.connectTimeoutMs);

    let opened = false;
    socket.onopen = () => {
      if (this.socket !== socket) return;
      opened = true;
      this.clearDeadline();
      this.heartbeatTimer = setInterval(() => this.checkConnection(), this.heartbeatMs);
      this.attempt = 0;
      this.setStatus('online');
      void this.flush();
      void this.catchUp();
    };
    socket.onmessage = (e: MessageEvent) => {
      if (this.socket !== socket) return;
      // Any message proves the connection is alive.
      this.clearDeadline();
      let message: ServerMessage;
      try {
        message = JSON.parse(String(e.data)) as ServerMessage;
      } catch {
        return;
      }
      void this.handle(message).catch((err: unknown) => console.error('Sync error', err));
    };
    socket.onclose = (e: CloseEvent) => {
      if (this.socket !== socket) return;
      this.dropConnection();
      if (e.code === SHARE_GONE_CODE) this.gone();
      else if (!opened) void this.checkGone();
    };
    // An error is always followed by close.
    socket.onerror = () => {};
  }

  /** Browsers don't tell why a connection was refused, so ask over HTTP. */
  private async checkGone(): Promise<void> {
    if (!this.onGone) return;
    try {
      const res = await this.fetchFn(`${this.baseUrl}/api/info`);
      if (res.status === 404 && ((await res.json()) as ShareGone).gone === true) this.gone();
    } catch {
      // No network, or an answer from something else, such as the proxy.
    }
  }

  private gone(): void {
    if (this.stopped || !this.onGone) return;
    this.stop();
    this.onGone();
  }

  /**
   * Give up on the current connection and retry later, unless stopped. Doesn't
   * wait for `onclose`, which can take minutes when the network is gone.
   */
  private dropConnection(): void {
    this.clearDeadline();
    clearInterval(this.heartbeatTimer);
    this.connectionAbort.abort();
    const socket = this.socket;
    this.socket = null;
    socket?.close();
    this.setStatus('offline');
    if (socket) this.scheduleReconnect();
  }

  /** Ping the server; the connection is dropped unless something comes back in time. */
  private checkConnection(): void {
    const socket = this.socket;
    // While connecting or already waiting for a reply, the running deadline decides.
    if (!socket || socket.readyState === socket.CONNECTING || this.deadline) return;
    if (socket.readyState !== socket.OPEN) {
      this.dropConnection();
      return;
    }
    this.setDeadline(this.heartbeatTimeoutMs);
    this.send(socket, { type: 'ping' });
  }

  private setDeadline(ms: number): void {
    this.clearDeadline();
    this.deadline = setTimeout(() => this.dropConnection(), ms);
  }

  private clearDeadline(): void {
    clearTimeout(this.deadline);
    this.deadline = undefined;
  }

  private send(socket: WebSocket, message: ClientMessage): void {
    socket.send(JSON.stringify(message));
  }

  private scheduleReconnect(): void {
    if (this.stopped) return;
    const base = Math.min(this.maxBackoffMs, this.initialBackoffMs * 2 ** this.attempt);
    const delay = base / 2 + Math.random() * (base / 2);
    this.attempt++;
    clearTimeout(this.reconnectTimer);
    this.reconnectTimer = setTimeout(() => this.connect(true), delay);
  }

  private async flush(): Promise<void> {
    const socket = this.socket;
    if (!socket || socket.readyState !== socket.OPEN) return;
    const pending = (await this.db.outbox.orderBy('ts').toArray()).filter(
      (e) => !this.inFlight.has(e.id),
    );
    if (this.socket !== socket || socket.readyState !== socket.OPEN) return;
    for (let i = 0; i < pending.length; i += MAX_PUSH_BATCH) {
      const batch = pending.slice(i, i + MAX_PUSH_BATCH);
      for (const e of batch) this.inFlight.add(e.id);
      this.send(socket, { type: 'push', events: batch });
    }
  }

  private async handle(message: ServerMessage): Promise<void> {
    switch (message.type) {
      case 'events':
        await this.receive(message.events, false);
        return;
      case 'ack':
        await this.db.outbox.bulkDelete(message.ids);
        for (const id of message.ids) this.inFlight.delete(id);
        return;
      case 'reject':
        console.warn('Server rejected events', message.ids, message.reason);
        await this.db.transaction('rw', this.db.events, this.db.outbox, async () => {
          await this.db.outbox.bulkDelete(message.ids);
          await this.db.events.bulkDelete(message.ids);
        });
        for (const id of message.ids) this.inFlight.delete(id);
        return;
      case 'pong':
        return;
      case 'error':
        console.warn('Sync server error', message.reason);
        // Allow pending events to be resent on the next flush.
        this.inFlight.clear();
        return;
    }
  }

  /**
   * Store server events. Catch-up pages are contiguous by construction;
   * broadcasts only advance `lastSeq` while there is no gap.
   */
  private async receive(stored: StoredEvent[], contiguous: boolean, pageLastSeq?: number) {
    for (const { event } of stored) this.clock.receive(event.ts);
    const { db } = this;
    const gap = await db.transaction('rw', db.events, db.meta, async () => {
      await db.events.bulkPut(stored.map((s) => s.event));
      await db.meta.put({ key: 'hlc', value: this.clock.last });
      const current = (await db.getMeta<number>('lastSeq')) ?? 0;
      let next = current;
      let gap = false;
      if (contiguous) {
        next = Math.max(current, pageLastSeq ?? stored.at(-1)?.seq ?? current);
      } else {
        for (const seq of stored.map((s) => s.seq).sort((a, b) => a - b)) {
          if (seq === next + 1) next = seq;
          else if (seq > next + 1) gap = true;
        }
      }
      if (next !== current) await db.meta.put({ key: 'lastSeq', value: next });
      return gap;
    });
    if (gap) void this.catchUp();
  }

  /** Pull everything after `lastSeq` over HTTP. */
  private catchUp(): Promise<void> {
    if (this.catchUpRunning) {
      this.catchUpAgain = true;
      return this.catchUpRunning;
    }
    this.catchUpRunning = (async () => {
      try {
        do {
          this.catchUpAgain = false;
          let hasMore = true;
          while (hasMore && !this.stopped) {
            const since = (await this.db.getMeta<number>('lastSeq')) ?? 0;
            const res = await this.fetchFn(`${this.baseUrl}/api/events?since=${since}`, {
              signal: this.connectionAbort.signal,
            });
            if (!res.ok) throw new Error(`Catch-up failed: HTTP ${res.status}`);
            const page = (await res.json()) as EventsPage;
            await this.receive(page.events, true, page.lastSeq);
            hasMore = page.hasMore;
          }
        } while (this.catchUpAgain && !this.stopped);
      } catch (err) {
        // Retried on the next (re)connect or gap.
        if (!(err instanceof DOMException && err.name === 'AbortError')) console.warn(err);
      } finally {
        this.catchUpRunning = null;
      }
    })();
    return this.catchUpRunning;
  }

  private setStatus(status: SyncStatus): void {
    if (this.status === status) return;
    this.status = status;
    this.onStatus?.(status);
  }

  private attachListeners(): void {
    if (typeof window === 'undefined') return;
    const online = () => this.reconnectNow();
    // Retries continue: a server on this machine or network may still be reachable.
    const offline = () => this.dropConnection();
    const visible = () => {
      if (document.visibilityState === 'visible') this.reconnectNow();
    };
    window.addEventListener('online', online);
    window.addEventListener('offline', offline);
    document.addEventListener('visibilitychange', visible);
    this.detachListeners = () => {
      window.removeEventListener('online', online);
      window.removeEventListener('offline', offline);
      document.removeEventListener('visibilitychange', visible);
    };
  }
}
