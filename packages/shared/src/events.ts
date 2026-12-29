import { z } from 'zod';
import { HLC_PATTERN } from './hlc.js';

/** The only list in phase 1 (GRCY-06). */
export const DEFAULT_LIST_ID = 'default';

/** Fields on every event. */
const listBase = {
  id: z.uuid(),
  listId: z.string().min(1),
  ts: z.string().regex(HLC_PATTERN, 'Invalid HLC timestamp'),
  clientId: z.string().min(1),
};

/** Fields on events about one item. List-level events have no `itemId`. */
const base = { ...listBase, itemId: z.string().min(1) };

const empty = z.object({}).strict();

/** Catalogue path, e.g. `["bakery", "pastry"]` (category id, subcategory id). */
export const itemPath = z.tuple([z.string().min(1), z.string().min(1)]);

/** Lower-case hex colour, e.g. `#d93a2b`. */
export const itemColor = z.string().regex(/^#[0-9a-f]{6}$/, 'Invalid colour');

/** OpenMoji hex code, e.g. `1F34E`, or an empty string for no icon. */
export const itemIconCode = z.string().regex(/^([0-9A-F]{4,6}(-[0-9A-F]{4,6})*)?$/, 'Invalid icon');

const itemFields = {
  title: z.string().trim().min(1).max(100),
  hint: z.string().trim().max(200),
  path: itemPath,
  /** One colour, two for a gradient, or none to use the category colour. */
  colors: z.array(itemColor).max(2),
  icon: itemIconCode.max(60),
};

export const itemCreated = z.object({
  ...base,
  type: z.literal('item.created'),
  payload: z
    .object({
      ...itemFields,
      hint: itemFields.hint.optional(),
      colors: itemFields.colors.optional(),
      icon: itemFields.icon.optional(),
    })
    .strict(),
});

export const itemUpdated = z.object({
  ...base,
  type: z.literal('item.updated'),
  payload: z
    .object({
      title: itemFields.title.optional(),
      hint: itemFields.hint.optional(),
      path: itemFields.path.optional(),
      colors: itemFields.colors.optional(),
      icon: itemFields.icon.optional(),
    })
    .strict()
    .refine((p) => Object.keys(p).length > 0, 'item.updated needs at least one field'),
});

export const itemDeleted = z.object({ ...base, type: z.literal('item.deleted'), payload: empty });

/** Undoes a deletion; the item keeps its details. */
export const itemRestored = z.object({ ...base, type: z.literal('item.restored'), payload: empty });

/** Deletes an item and hides it from the deleted items as well. */
export const itemPurged = z.object({ ...base, type: z.literal('item.purged'), payload: empty });

export const listItemAdded = z.object({
  ...base,
  type: z.literal('list.item_added'),
  payload: empty,
});

export const listItemChecked = z.object({
  ...base,
  type: z.literal('list.item_checked'),
  payload: empty,
});

export const listItemRemoved = z.object({
  ...base,
  type: z.literal('list.item_removed'),
  payload: empty,
});

/** Hides earlier check-offs from the completed view; the log keeps them. */
export const listHistoryCleared = z.object({
  ...listBase,
  type: z.literal('list.history_cleared'),
  payload: empty,
});

export const grocryEvent = z.discriminatedUnion('type', [
  itemCreated,
  itemUpdated,
  itemDeleted,
  itemRestored,
  itemPurged,
  listItemAdded,
  listItemChecked,
  listItemRemoved,
  listHistoryCleared,
]);

export type GrocryEvent = z.infer<typeof grocryEvent>;
export type GrocryEventType = GrocryEvent['type'];
export type EventOf<T extends GrocryEventType> = Extract<GrocryEvent, { type: T }>;
/** Event types that target one item (and carry `itemId`). */
export type ItemEventType = Extract<GrocryEvent, { itemId: string }>['type'];
/** Event types that target a whole list (no `itemId`). */
export type ListEventType = Exclude<GrocryEventType, ItemEventType>;

export function parseEvent(input: unknown): GrocryEvent {
  return grocryEvent.parse(input);
}

export function safeParseEvent(input: unknown) {
  return grocryEvent.safeParse(input);
}
