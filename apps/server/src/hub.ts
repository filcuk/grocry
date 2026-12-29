import {
  clientMessage,
  grocryEvent,
  type EventsPage,
  type GrocryEvent,
  type ServerMessage,
} from '@grocry/shared';
import type { WebSocket } from 'ws';
import type { EventLog } from './db.js';

export interface HubOptions {
  onError: (err: unknown) => void;
  /** Checked on every message; once false, the socket is closed with `closedCode`. */
  isOpen?: () => boolean;
  closedCode?: number;
  /** Why an event is refused although it is valid, or null to accept it. */
  refuse?: (event: GrocryEvent) => string | null;
  maxClients?: number;
  /** Sockets that send more than this in 10 seconds are closed. */
  maxMessagesPer10s?: number;
}

/** Keeps the clients of one event log in sync (GRCY-05). */
export class SyncHub {
  private readonly clients = new Set<WebSocket>();
  private readonly alive = new WeakSet<WebSocket>();

  constructor(
    private readonly log: EventLog,
    private readonly options: HubOptions,
  ) {}

  get size(): number {
    return this.clients.size;
  }

  connect(socket: WebSocket): void {
    const { maxClients = Infinity, maxMessagesPer10s = Infinity } = this.options;
    if (this.clients.size >= maxClients) {
      socket.close(1013, 'Too many connections');
      return;
    }
    this.clients.add(socket);
    this.alive.add(socket);
    socket.on('pong', () => this.alive.add(socket));
    socket.on('close', () => this.clients.delete(socket));

    let windowStart = Date.now();
    let received = 0;
    socket.on('message', (raw) => {
      // Messages already on their way when the socket was closed.
      if (socket.readyState !== socket.OPEN) return;
      if (Date.now() - windowStart >= 10_000) {
        windowStart = Date.now();
        received = 0;
      }
      if (++received > maxMessagesPer10s) {
        socket.close(1008, 'Too many messages');
        return;
      }
      if (this.options.isOpen?.() === false) {
        this.close();
        return;
      }
      this.handle(socket, raw.toString());
    });
  }

  /** Drops clients that didn't answer the previous ping, and pings the others. */
  ping(): void {
    for (const socket of this.clients) {
      if (!this.alive.has(socket)) {
        socket.terminate();
        continue;
      }
      this.alive.delete(socket);
      socket.ping();
    }
  }

  /** Tells every client that this log is gone. */
  close(): void {
    for (const socket of this.clients) socket.close(this.options.closedCode ?? 1000);
  }

  terminate(): void {
    for (const socket of this.clients) socket.terminate();
  }

  private send(socket: WebSocket, message: ServerMessage): void {
    if (socket.readyState === socket.OPEN) socket.send(JSON.stringify(message));
  }

  private handle(socket: WebSocket, raw: string): void {
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      this.send(socket, { type: 'error', reason: 'Invalid JSON' });
      return;
    }
    const message = clientMessage.safeParse(parsed);
    if (!message.success) {
      this.send(socket, { type: 'error', reason: 'Invalid message' });
      return;
    }
    if (message.data.type === 'ping') {
      this.send(socket, { type: 'pong' });
      return;
    }

    const valid: GrocryEvent[] = [];
    const rejected = new Map<string, string[]>();
    const reject = (id: string, reason: string) =>
      rejected.set(reason, [...(rejected.get(reason) ?? []), id]);
    for (const candidate of message.data.events) {
      const event = grocryEvent.safeParse(candidate);
      if (!event.success) {
        reject(idOf(candidate), 'Invalid event');
        continue;
      }
      const refusal = this.options.refuse?.(event.data) ?? null;
      if (refusal === null) valid.push(event.data);
      else reject(event.data.id, refusal);
    }

    let stored;
    try {
      const result = this.log.insert(valid);
      stored = result.stored;
      for (const id of result.full) reject(id, 'The list is full');
    } catch (err) {
      this.options.onError(err);
      this.send(socket, { type: 'error', reason: 'Storage failure' });
      return;
    }

    for (const [reason, ids] of rejected) this.send(socket, { type: 'reject', ids, reason });
    const dropped = new Set([...rejected.values()].flat());
    const acked = valid.map((e) => e.id).filter((id) => !dropped.has(id));
    if (acked.length > 0) this.send(socket, { type: 'ack', ids: acked });
    if (stored.length > 0) {
      for (const client of this.clients) this.send(client, { type: 'events', events: stored });
    }
  }
}

/** One page of the catch-up after `since`. */
export function eventsPage(log: EventLog, since: number, limit: number): EventsPage {
  const events = log.since(since, limit + 1);
  const hasMore = events.length > limit;
  if (hasMore) events.pop();
  return { events, lastSeq: events.at(-1)?.seq ?? since, hasMore };
}

function idOf(candidate: unknown): string {
  if (typeof candidate === 'object' && candidate !== null && 'id' in candidate) {
    const { id } = candidate as { id: unknown };
    if (typeof id === 'string') return id;
  }
  return '';
}
