import { ONE_OFF_PATH, isValidPath, type EventOf, type ItemEventType } from '@grocry/shared';
import type { SyncClient } from './sync.js';

type ItemCreatedPayload = EventOf<'item.created'>['payload'];
type ItemUpdatedPayload = EventOf<'item.updated'>['payload'];

export interface Actions {
  addToList(itemId: string): Promise<EventOf<'list.item_added'>>;
  checkOff(itemId: string): Promise<EventOf<'list.item_checked'>>;
  removeFromList(itemId: string): Promise<EventOf<'list.item_removed'>>;
  createItem(item: ItemCreatedPayload): Promise<EventOf<'item.created'>>;
  /** Put a typed item on the list without offering it in the catalogue. */
  addOneOff(title: string): Promise<EventOf<'list.item_added'>>;
  updateItem(itemId: string, patch: ItemUpdatedPayload): Promise<EventOf<'item.updated'>>;
  deleteItem(itemId: string): Promise<EventOf<'item.deleted'>>;
  /** Undo a deletion. */
  restoreItem(itemId: string): Promise<EventOf<'item.restored'>>;
  /** Delete for good: the item can no longer be restored from the app. */
  purgeItem(itemId: string): Promise<EventOf<'item.purged'>>;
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

  const create = (item: ItemCreatedPayload) =>
    emit('item.created', `custom.${crypto.randomUUID()}`, item);

  return {
    addToList: (itemId) => emit('list.item_added', itemId, {}),
    checkOff: (itemId) => emit('list.item_checked', itemId, {}),
    removeFromList: (itemId) => emit('list.item_removed', itemId, {}),
    createItem: async (item) => {
      checkPath(item.path);
      return create(item);
    },
    addOneOff: async (title) => {
      const { itemId } = await create({ title, path: [...ONE_OFF_PATH] });
      return emit('list.item_added', itemId, {});
    },
    updateItem: async (itemId, patch) => {
      checkPath(patch.path);
      return emit('item.updated', itemId, patch);
    },
    deleteItem: (itemId) => emit('item.deleted', itemId, {}),
    restoreItem: (itemId) => emit('item.restored', itemId, {}),
    purgeItem: (itemId) => emit('item.purged', itemId, {}),
    clearHistory: async () => (await client).emitListEvent('list.history_cleared', {}),
  };
}
