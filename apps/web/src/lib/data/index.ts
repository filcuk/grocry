import type { State } from '@grocry/shared';
import { writable, type Readable } from 'svelte/store';
import { createActions, type Actions } from './actions.js';
import { GrocryDB } from './db.js';
import { loadedStore, stateStore } from './store.js';
import { SyncClient, type SyncStatus } from './sync.js';

export interface Grocry {
  state: Readable<State>;
  /** False until `state` includes the local event log. */
  loaded: Readable<boolean>;
  status: Readable<SyncStatus>;
  actions: Actions;
  sync: Promise<SyncClient>;
}

let instance: Grocry | undefined;

/**
 * Browser-only singleton: local DB, sync client, stores and actions.
 * Stores are available immediately; the sync client starts in the background.
 */
export function getGrocry(): Grocry {
  if (instance) return instance;
  const db = new GrocryDB();
  const status = writable<SyncStatus>('connecting');
  const sync = SyncClient.create({
    db,
    baseUrl: location.origin,
    onStatus: (s) => status.set(s),
  }).then((client) => {
    client.start();
    return client;
  });
  const state = stateStore(db);
  instance = {
    state,
    loaded: loadedStore(state),
    status: { subscribe: status.subscribe },
    actions: createActions(sync),
    sync,
  };
  return instance;
}

export type { Actions, SyncStatus };
