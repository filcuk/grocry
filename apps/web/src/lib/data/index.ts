import type { ShareInfo, State } from '@grocry/shared';
import { readonly, writable, type Readable } from 'svelte/store';
import { resolve } from '$app/paths';
import { shareId } from '#lib/share.ts';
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
  /** Only when this is a temporary share. */
  share: {
    /** ISO date, or null until the server has told. */
    expiresAt: Readable<string | null>;
    /** It has expired or was deleted. */
    gone: Readable<boolean>;
  } | null;
}

let instance: Grocry | undefined;

/**
 * Browser-only singleton: local DB, sync client, stores and actions.
 * Stores are available immediately; the sync client starts in the background.
 */
export function getGrocry(): Grocry {
  if (instance) return instance;
  // Each share has its own database, so it never mixes with the main list.
  const db = new GrocryDB(shareId ? `grocry-share-${shareId}` : undefined);
  const baseUrl = new URL(resolve('/'), location.origin).href;
  const status = writable<SyncStatus>('connecting');
  const expiresAt = writable<string | null>(null);
  const gone = writable(false);

  let expiryKnown = false;
  const loadExpiry = async () => {
    const res = await fetch(`${baseUrl}api/info`);
    if (!res.ok) return;
    expiresAt.set(((await res.json()) as ShareInfo).expiresAt);
    expiryKnown = true;
  };

  const sync = SyncClient.create({
    db,
    baseUrl,
    onStatus: (s) => {
      status.set(s);
      if (shareId && s === 'online' && !expiryKnown) {
        loadExpiry().catch((err: unknown) => console.warn('Failed to load the expiry', err));
      }
    },
    ...(shareId && {
      onGone: () => {
        gone.set(true);
        db.delete().catch((err: unknown) => console.warn('Failed to delete local data', err));
      },
    }),
  }).then((client) => {
    client.start();
    return client;
  });
  const state = stateStore(db);
  instance = {
    state,
    loaded: loadedStore(state),
    status: readonly(status),
    actions: createActions(sync),
    sync,
    share: shareId ? { expiresAt: readonly(expiresAt), gone: readonly(gone) } : null,
  };
  return instance;
}

export type { Actions, SyncStatus };
