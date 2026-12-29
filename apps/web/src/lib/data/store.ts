import { initialState, reduce, seedItems, type State } from '@grocry/shared';
import { liveQuery } from 'dexie';
import { derived, readable, type Readable } from 'svelte/store';
import type { GrocryDB } from './db.js';

/** Shown until the local event log has been read. */
const seedState = initialState(seedItems);

/**
 * Derived app state, recomputed whenever the local event log changes
 * (including writes from other tabs).
 */
export function stateStore(db: GrocryDB): Readable<State> {
  return readable(seedState, (set) => {
    const subscription = liveQuery(() => db.events.toArray()).subscribe({
      next: (events) => set(reduce(events, seedItems)),
      error: (err: unknown) => console.error('Failed to read events', err),
    });
    return () => subscription.unsubscribe();
  });
}

/**
 * Whether `state` includes the local event log. Until then it is only the seed,
 * so forms must not copy values from it.
 */
export function loadedStore(state: Readable<State>): Readable<boolean> {
  return derived(state, (s) => s !== seedState);
}

/** Number of local changes not yet acknowledged by the server. */
export function pendingStore(db: GrocryDB): Readable<number> {
  return readable(0, (set) => {
    const subscription = liveQuery(() => db.outbox.count()).subscribe({
      next: set,
      error: (err: unknown) => console.error('Failed to read outbox', err),
    });
    return () => subscription.unsubscribe();
  });
}
