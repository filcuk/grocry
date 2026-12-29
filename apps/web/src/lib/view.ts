import {
  DEFAULT_LIST_ID,
  ONE_OFF_PATH,
  activeItems,
  categories,
  deletedItems,
  isOneOff,
  listItems,
  type CatalogueItem,
  type Category,
  type State,
} from '@grocry/shared';
import type { HeldRow } from './recentChecks.js';

export type ListRow = ReturnType<typeof listItems>[number];

export interface GroupedRow extends ListRow {
  /** Just checked off and still shown so it can be undone. */
  checked: boolean;
}

export interface ListGroup {
  /** Category id, also for groups without a known category. */
  id: string;
  title: string;
  category: Category | undefined;
  rows: GroupedRow[];
}

const categoryOrder = new Map(categories.map((c, i) => [c.id, i]));

/**
 * Shopping list grouped by category in catalogue order; oldest first within a
 * group. `held` rows (see `RecentChecks`) stay in place after being checked off.
 */
export function groupedList(
  state: State,
  held: ReadonlyMap<string, HeldRow> = new Map(),
  listId = DEFAULT_LIST_ID,
): ListGroup[] {
  const rowsById = new Map<string, GroupedRow>();
  for (const row of listItems(state, listId)) {
    const addedAt = held.get(row.itemId)?.row.addedAt ?? row.addedAt;
    rowsById.set(row.itemId, { ...row, addedAt, checked: false });
  }
  for (const [itemId, { row, checked, undoneAt }] of held) {
    const item = state.items.get(itemId);
    if (rowsById.has(itemId) || !item || item.deleted) continue;
    // Just undone, but `state` still has the earlier check-off: without the row,
    // the list would close the gap and open it again.
    const checkedAt = state.checked.get(listId)?.get(itemId);
    const undoing = undoneAt !== undefined && checkedAt !== undefined && checkedAt < undoneAt;
    if (checked || undoing) rowsById.set(itemId, { ...row, item, checked });
  }

  const groups = new Map<string, GroupedRow[]>();
  const ordered = [...rowsById.values()].sort((a, b) =>
    a.addedAt !== b.addedAt ? (a.addedAt < b.addedAt ? -1 : 1) : a.itemId < b.itemId ? -1 : 1,
  );
  for (const row of ordered) {
    const key = row.item.path[0];
    let rows = groups.get(key);
    if (!rows) groups.set(key, (rows = []));
    rows.push(row);
  }
  return [...groups.entries()]
    .sort(([a], [b]) => (categoryOrder.get(a) ?? Infinity) - (categoryOrder.get(b) ?? Infinity))
    .map(([id, rows]) => {
      const category = categories.find((c) => c.id === id);
      const title = category?.title ?? (id === ONE_OFF_PATH[0] ? 'One off' : 'Other');
      return { id, title, category, rows };
    });
}

/** Ids of items currently on the list. */
export function onListIds(state: State, listId = DEFAULT_LIST_ID): Set<string> {
  return new Set(state.lists.get(listId)?.keys() ?? []);
}

const atPath = (items: CatalogueItem[], categoryId: string, subcategoryId: string) =>
  items
    .filter((i) => i.path[0] === categoryId && i.path[1] === subcategoryId)
    .sort((a, b) => a.title.localeCompare(b.title, 'en-GB'));

/** Items at a catalogue path, alphabetical. */
export function itemsAt(state: State, categoryId: string, subcategoryId: string): CatalogueItem[] {
  return atPath(activeItems(state), categoryId, subcategoryId);
}

/** Deleted items at a catalogue path that can still be restored, alphabetical. */
export function deletedItemsAt(
  state: State,
  categoryId: string,
  subcategoryId: string,
): CatalogueItem[] {
  return atPath(deletedItems(state), categoryId, subcategoryId);
}

/** How many list items sit under a category (and optionally a subcategory). */
export function countOnList(
  state: State,
  categoryId: string,
  subcategoryId?: string,
  listId = DEFAULT_LIST_ID,
): number {
  return listItems(state, listId).filter(
    (r) => r.item.path[0] === categoryId && (!subcategoryId || r.item.path[1] === subcategoryId),
  ).length;
}

const normalise = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();

export interface SearchResult {
  item: CatalogueItem;
  /** "Category › Subcategory", for context in results. */
  where: string;
}

/**
 * Catalogue search: every word of the query must appear in the item's title,
 * hint, subcategory or category (case- and accent-insensitive). Title matches
 * rank first, then alphabetical. One-off items are never offered again.
 */
export function searchItems(state: State, query: string, limit = 50): SearchResult[] {
  const q = normalise(query).trim();
  const words = q.split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];

  const scored: { result: SearchResult; score: number }[] = [];
  for (const item of activeItems(state)) {
    if (isOneOff(item)) continue;
    const category = categories.find((c) => c.id === item.path[0]);
    const sub = category?.subcategories.find((s) => s.id === item.path[1]);
    const title = normalise(item.title);
    const haystack = [
      title,
      normalise(item.hint),
      normalise(sub?.title ?? ''),
      normalise(category?.title ?? ''),
    ].join(' ');
    if (!words.every((w) => haystack.includes(w))) continue;

    const score = title.startsWith(q)
      ? 0
      : title.split(/[\s-]+/).some((part) => part.startsWith(words[0]!))
        ? 1
        : title.includes(words[0]!)
          ? 2
          : 3;
    scored.push({
      result: { item, where: [category?.title, sub?.title].filter(Boolean).join(' › ') },
      score,
    });
  }

  return scored
    .sort(
      (a, b) =>
        a.score - b.score || a.result.item.title.localeCompare(b.result.item.title, 'en-GB'),
    )
    .slice(0, limit)
    .map((s) => s.result);
}
