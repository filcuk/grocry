import type { GrocryEvent } from './events.js';

/** A catalogue item as shipped in the seed (GRCY-08). */
export interface SeedItem {
  id: string;
  title: string;
  hint?: string;
  /** One colour, or two for a gradient (hex). */
  colors?: readonly string[];
  path: readonly [string, string];
}

/** A catalogue item after applying events (GRCY-07). */
export interface CatalogueItem {
  id: string;
  title: string;
  hint: string;
  path: readonly [string, string];
  /** One colour or two for a gradient; when empty the UI uses the category colour. */
  colors: readonly string[];
  /** Chosen icon code; empty for none, undefined for the app's default. */
  icon?: string;
  source: 'seed' | 'custom';
  deleted: boolean;
  /** Deleted forever: also hidden from the deleted items. Implies `deleted`. */
  purged: boolean;
}

export interface ListEntry {
  itemId: string;
  /** HLC timestamp of the add that put the item on the list. */
  addedAt: string;
}

export interface State {
  items: Map<string, CatalogueItem>;
  /** listId -> itemId -> entry. Only items currently on the list are present. */
  lists: Map<string, Map<string, ListEntry>>;
  /**
   * listId -> itemId -> HLC timestamp of the check-off. Holds items checked off
   * and not re-added since, back to the last `list.history_cleared`.
   */
  checked: Map<string, Map<string, string>>;
}

/** Order used by the reducer: by HLC timestamp, then event id. */
export function compareEvents(a: GrocryEvent, b: GrocryEvent): number {
  if (a.ts !== b.ts) return a.ts < b.ts ? -1 : 1;
  if (a.id !== b.id) return a.id < b.id ? -1 : 1;
  return 0;
}

/** Union of events, deduplicated by id and sorted for folding. */
export function mergeEvents(...logs: readonly (readonly GrocryEvent[])[]): GrocryEvent[] {
  const byId = new Map<string, GrocryEvent>();
  for (const log of logs) for (const e of log) if (!byId.has(e.id)) byId.set(e.id, e);
  return [...byId.values()].sort(compareEvents);
}

export function initialState(seed: readonly SeedItem[] = []): State {
  const items = new Map<string, CatalogueItem>();
  for (const s of seed) {
    items.set(s.id, {
      id: s.id,
      title: s.title,
      hint: s.hint ?? '',
      path: s.path,
      colors: s.colors ?? [],
      source: 'seed',
      deleted: false,
      purged: false,
    });
  }
  return { items, lists: new Map(), checked: new Map() };
}

/**
 * Derive state from events. Deterministic: the result depends only on the
 * set of events (and the seed), not on their input order or duplicates.
 * Folding in (ts, id) order makes later writes win field by field (LWW).
 */
export function reduce(events: readonly GrocryEvent[], seed: readonly SeedItem[] = []): State {
  const state = initialState(seed);
  for (const e of mergeEvents(events)) apply(state, e);
  return state;
}

function apply(state: State, e: GrocryEvent): void {
  switch (e.type) {
    case 'item.created': {
      const existing = state.items.get(e.itemId);
      const icon = e.payload.icon ?? existing?.icon;
      state.items.set(e.itemId, {
        id: e.itemId,
        title: e.payload.title,
        hint: e.payload.hint ?? '',
        path: e.payload.path,
        colors: e.payload.colors ?? existing?.colors ?? [],
        ...(icon !== undefined ? { icon } : {}),
        source: existing?.source ?? 'custom',
        deleted: false,
        purged: false,
      });
      return;
    }
    case 'item.updated': {
      const item = state.items.get(e.itemId);
      if (!item) return;
      const { title, hint, path, colors, icon } = e.payload;
      if (title !== undefined) item.title = title;
      if (hint !== undefined) item.hint = hint;
      if (path !== undefined) item.path = path;
      if (colors !== undefined) item.colors = colors;
      if (icon !== undefined) item.icon = icon;
      return;
    }
    case 'item.deleted': {
      const item = state.items.get(e.itemId);
      if (item) item.deleted = true;
      return;
    }
    case 'item.restored':
    case 'item.purged': {
      const item = state.items.get(e.itemId);
      if (item) item.deleted = item.purged = e.type === 'item.purged';
      return;
    }
    case 'list.item_added': {
      const list = mapOf(state.lists, e.listId);
      if (!list.has(e.itemId)) list.set(e.itemId, { itemId: e.itemId, addedAt: e.ts });
      state.checked.get(e.listId)?.delete(e.itemId);
      return;
    }
    case 'list.item_checked':
      // Only a check that takes an item off the list counts as completing it.
      if (state.lists.get(e.listId)?.delete(e.itemId)) {
        mapOf(state.checked, e.listId).set(e.itemId, e.ts);
      }
      return;
    case 'list.item_removed':
      state.lists.get(e.listId)?.delete(e.itemId);
      return;
    case 'list.history_cleared':
      state.checked.get(e.listId)?.clear();
      return;
  }
}

function mapOf<V>(maps: Map<string, Map<string, V>>, listId: string): Map<string, V> {
  let map = maps.get(listId);
  if (!map) {
    map = new Map();
    maps.set(listId, map);
  }
  return map;
}

/** Items currently on a list, oldest first. Deleted or unknown items are hidden. */
export function listItems(state: State, listId: string): (ListEntry & { item: CatalogueItem })[] {
  const list = state.lists.get(listId);
  if (!list) return [];
  const out: (ListEntry & { item: CatalogueItem })[] = [];
  for (const entry of list.values()) {
    const item = state.items.get(entry.itemId);
    if (item && !item.deleted) out.push({ ...entry, item });
  }
  return out.sort((a, b) =>
    a.addedAt !== b.addedAt ? (a.addedAt < b.addedAt ? -1 : 1) : a.itemId < b.itemId ? -1 : 1,
  );
}

export interface CompletedEntry {
  itemId: string;
  /** HLC timestamp of the check-off. */
  checkedAt: string;
  item: CatalogueItem;
}

/** Checked-off items not back on the list, most recent first. Deleted items are hidden. */
export function completedItems(state: State, listId: string): CompletedEntry[] {
  const checked = state.checked.get(listId);
  if (!checked) return [];
  const out: CompletedEntry[] = [];
  for (const [itemId, checkedAt] of checked) {
    const item = state.items.get(itemId);
    if (item && !item.deleted) out.push({ itemId, checkedAt, item });
  }
  return out.sort((a, b) =>
    a.checkedAt !== b.checkedAt
      ? a.checkedAt > b.checkedAt
        ? -1
        : 1
      : a.itemId < b.itemId
        ? -1
        : 1,
  );
}

/** Catalogue items that have not been deleted. */
export function activeItems(state: State): CatalogueItem[] {
  return [...state.items.values()].filter((i) => !i.deleted);
}

/** Deleted catalogue items that can still be restored. */
export function deletedItems(state: State): CatalogueItem[] {
  return [...state.items.values()].filter((i) => i.deleted && !i.purged);
}
