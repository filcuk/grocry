import { isValidPath, type EventOf, type ItemEventType } from '@grocry/shared';
import type { SyncClient } from './sync.js';

type ItemCreatedPayload = EventOf<'item.created'>['payload'];
type ItemUpdatedPayload = EventOf<'item.updated'>['payload'];

export interface Actions {
  addToList(itemId: string): Promise<EventOf<'list.item_added'>>;
  checkOff(itemId: string): Promise<EventOf<'list.item_checked'>>;
  removeFromList(itemId: string): Promise<EventOf<'list.item_removed'>>;
  createItem(item: ItemCreatedPayload): Promise<EventOf<'item.created'>>;
  updateItem(itemId: string, patch: ItemUpdatedPayload): Promise<EventOf<'item.updated'>>;
  deleteItem(itemId: string): Promise<EventOf<'item.deleted'>>;
  /** Empty the completed view; the event log keeps the history. */
  clearHistory(): Promise<EventOf<'list.history_cleared'>>;
}

/** User-level operations. All of them validate and fail with a rejected promise. */
export function createActions(client: SyncClient | Promise<SyncClient>): Actions {
  const emit = async <T extends ItemEventType>(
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
    clearHistory: async () => (await client).emitListEvent('list.history_cleared', {}),
  };
}
