import {
  DEFAULT_LIST_ID,
  activeItems,
  categories,
  listItems,
  type CatalogueItem,
  type Category,
  type State,
} from '@grocry/shared';

export type ListRow = ReturnType<typeof listItems>[number];

export interface ListGroup {
  category: Category | undefined;
  rows: ListRow[];
}

const categoryOrder = new Map(categories.map((c, i) => [c.id, i]));

/** Shopping list grouped by category in catalogue order; oldest first within a group. */
export function groupedList(state: State, listId = DEFAULT_LIST_ID): ListGroup[] {
  const groups = new Map<string, ListRow[]>();
  for (const row of listItems(state, listId)) {
    const key = row.item.path[0];
    let rows = groups.get(key);
    if (!rows) groups.set(key, (rows = []));
    rows.push(row);
  }
  return [...groups.entries()]
    .sort(([a], [b]) => (categoryOrder.get(a) ?? Infinity) - (categoryOrder.get(b) ?? Infinity))
    .map(([id, rows]) => ({ category: categories.find((c) => c.id === id), rows }));
}

/** Ids of items currently on the list. */
export function onListIds(state: State, listId = DEFAULT_LIST_ID): Set<string> {
  return new Set(state.lists.get(listId)?.keys() ?? []);
}

/** Items at a catalogue path, alphabetical. */
export function itemsAt(state: State, categoryId: string, subcategoryId: string): CatalogueItem[] {
  return activeItems(state)
    .filter((i) => i.path[0] === categoryId && i.path[1] === subcategoryId)
    .sort((a, b) => a.title.localeCompare(b.title, 'en-GB'));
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
