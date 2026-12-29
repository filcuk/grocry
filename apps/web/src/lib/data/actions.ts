import {
  isValidPath,
  type EventOf,
  type GrocryEvent,
  type GrocryEventType,
} from '@grocry/shared';
import type { SyncClient } from './sync.js';

type ItemCreatedPayload = EventOf<'item.created'>['payload'];
type ItemUpdatedPayload = EventOf<'item.updated'>['payload'];

export interface Actions {
  addToList(itemId: string): Promise<GrocryEvent>;
  checkOff(itemId: string): Promise<GrocryEvent>;
  removeFromList(itemId: string): Promise<GrocryEvent>;
  createItem(item: ItemCreatedPayload): Promise<GrocryEvent>;
  updateItem(itemId: string, patch: ItemUpdatedPayload): Promise<GrocryEvent>;
  deleteItem(itemId: string): Promise<GrocryEvent>;
}

/** User-level operations. All of them validate and fail with a rejected promise. */
export function createActions(client: SyncClient | Promise<SyncClient>): Actions {
  const emit = async <T extends GrocryEventType>(
    type: T,
    itemId: string,
    payload: EventOf<T>['payload'],
  ) => (await client).emit(type, itemId, payload);

  const checkPath = (path: ItemCreatedPayload['path'] | undefined) => {
    if (path && !isValidPath(path)) throw new Error(`Unknown catalogue path: ${path.join(' > ')}`);
  };

  return {
    addToList: (itemId) => emit('list.item_added', itemId, {}),
    checkOff: (itemId) => emit('list.item_checked', itemId, {}),
    removeFromList: (itemId) => emit('list.item_removed', itemId, {}),
    createItem: async (item) => {
      checkPath(item.path);
      return emit('item.created', `custom.${crypto.randomUUID()}`, item);
    },
    updateItem: async (itemId, patch) => {
      checkPath(patch.path);
      return emit('item.updated', itemId, patch);
    },
    deleteItem: (itemId) => emit('item.deleted', itemId, {}),
  };
}
