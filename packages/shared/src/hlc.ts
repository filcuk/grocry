/**
 * Hybrid logical clock (HLC).
 *
 * Timestamps are encoded as fixed-width strings so that plain string
 * comparison gives the same order as comparing (wall, counter, node).
 *
 * Format: `<wall ms, 15 digits>:<counter, 4 hex digits>:<node>`
 */

export interface Hlc {
  /** Wall-clock component in milliseconds since the epoch. */
  wall: number;
  /** Logical counter, disambiguates events within the same millisecond. */
  counter: number;
  /** Node (client) id, makes timestamps globally unique. */
  node: string;
}

const WALL_WIDTH = 15;
const COUNTER_WIDTH = 4;
const MAX_COUNTER = 16 ** COUNTER_WIDTH - 1;

export const HLC_PATTERN = /^(\d{15}):([0-9a-f]{4}):(.+)$/;

export function encodeHlc({ wall, counter, node }: Hlc): string {
  if (!Number.isSafeInteger(wall) || wall < 0) throw new RangeError(`Invalid HLC wall: ${wall}`);
  if (!Number.isInteger(counter) || counter < 0 || counter > MAX_COUNTER) {
    throw new RangeError(`Invalid HLC counter: ${counter}`);
  }
  if (node.length === 0) throw new RangeError('HLC node must not be empty');
  return `${String(wall).padStart(WALL_WIDTH, '0')}:${counter
    .toString(16)
    .padStart(COUNTER_WIDTH, '0')}:${node}`;
}

export function decodeHlc(ts: string): Hlc {
  const match = HLC_PATTERN.exec(ts);
  if (!match) throw new SyntaxError(`Invalid HLC timestamp: ${ts}`);
  const [, wall, counter, node] = match as unknown as [string, string, string, string];
  return { wall: Number(wall), counter: parseInt(counter, 16), node };
}

export function compareHlc(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Advance the local clock for a local event. */
export function tick(local: Hlc, wallNow: number): Hlc {
  if (wallNow > local.wall) return { wall: wallNow, counter: 0, node: local.node };
  return { wall: local.wall, counter: nextCounter(local.counter), node: local.node };
}

/** Merge a remote timestamp into the local clock. */
export function receive(local: Hlc, remote: Hlc, wallNow: number): Hlc {
  const wall = Math.max(local.wall, remote.wall, wallNow);
  let counter: number;
  if (wall === local.wall && wall === remote.wall) {
    counter = nextCounter(Math.max(local.counter, remote.counter));
  } else if (wall === local.wall) {
    counter = nextCounter(local.counter);
  } else if (wall === remote.wall) {
    counter = nextCounter(remote.counter);
  } else {
    counter = 0;
  }
  return { wall, counter, node: local.node };
}

function nextCounter(counter: number): number {
  if (counter >= MAX_COUNTER) throw new RangeError('HLC counter overflow');
  return counter + 1;
}

/** Stateful clock for one client. */
export class HlcClock {
  private state: Hlc;

  constructor(
    node: string,
    private readonly wallClock: () => number = Date.now,
    last?: string,
  ) {
    this.state = last ? { ...decodeHlc(last), node } : { wall: 0, counter: 0, node };
  }

  /** Timestamp for a new local event. */
  now(): string {
    this.state = tick(this.state, this.wallClock());
    return encodeHlc(this.state);
  }

  /** Observe a remote timestamp so later local events sort after it. */
  receive(ts: string): void {
    this.state = receive(this.state, decodeHlc(ts), this.wallClock());
  }

  /** Last issued or observed timestamp (for persisting). */
  get last(): string {
    return encodeHlc(this.state);
  }
}
