import { z } from 'zod';
import type { GrocryEvent } from './events.js';

/**
 * Sync protocol (GRCY-05).
 *
 * - Client opens `/ws`, then catches up with `GET /api/events?since=<lastSeq>`.
 *   Opening the socket first means nothing is missed; duplicates are harmless
 *   because merging is idempotent by event id.
 * - Client sends `push` with outbox events. The server stores them
 *   (`INSERT OR IGNORE`), replies `ack` with the ids it has durably stored
 *   (including ones it already had), and broadcasts newly stored events to
 *   every client (the sender included) as `events`.
 * - Events the server rejects come back in `reject` and should be dropped
 *   from the outbox.
 * - Client sends `ping` to check the connection is alive and the server
 *   replies `pong`. Browsers don't expose protocol-level WebSocket pings.
 */

export const MAX_PUSH_BATCH = 500;

/** An event as stored by the server, with its monotonic sequence number. */
export interface StoredEvent {
  seq: number;
  event: GrocryEvent;
}

export const clientMessage = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('push'),
    // Validated one by one on the server so a single bad event doesn't block the batch.
    events: z.array(z.unknown()).min(1).max(MAX_PUSH_BATCH),
  }),
  z.object({ type: z.literal('ping') }),
]);

export type ClientMessage = { type: 'push'; events: GrocryEvent[] } | { type: 'ping' };

export type ServerMessage =
  | { type: 'events'; events: StoredEvent[] }
  | { type: 'ack'; ids: string[] }
  | { type: 'reject'; ids: string[]; reason: string }
  | { type: 'pong' }
  | { type: 'error'; reason: string };

/** Response of `GET /api/events?since=`. */
export interface EventsPage {
  events: StoredEvent[];
  /** Highest seq in this page, or `since` if the page is empty. */
  lastSeq: number;
  hasMore: boolean;
}

export const eventsQuery = z.object({
  since: z.coerce.number().int().min(0).default(0),
  limit: z.coerce.number().int().min(1).max(5000).default(1000),
});
