import { initialState, reduce, seedItems, type State } from '@grocry/shared';
import { liveQuery } from 'dexie';
import { readable, type Readable } from 'svelte/store';
import type { GrocryDB } from './db.js';

/**
 * Derived app state, recomputed whenever the local event log changes
 * (including writes from other tabs).
 */
export function stateStore(db: GrocryDB): Readable<State> {
  return readable(initialState(seedItems), (set) => {
    const subscription = liveQuery(() => db.events.toArray()).subscribe({
      next: (events) => set(reduce(events, seedItems)),
      error: (err: unknown) => console.error('Failed to read events', err),
    });
    return () => subscription.unsubscribe();
  });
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
