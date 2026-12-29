import { z } from 'zod';
import { HLC_PATTERN } from './hlc.js';

/** The only list in phase 1 (GRCY-06). */
export const DEFAULT_LIST_ID = 'default';

const base = {
  id: z.uuid(),
  listId: z.string().min(1),
  itemId: z.string().min(1),
  ts: z.string().regex(HLC_PATTERN, 'Invalid HLC timestamp'),
  clientId: z.string().min(1),
};

const empty = z.object({}).strict();

/** Catalogue path, e.g. `["bakery", "pastry"]` (category id, subcategory id). */
export const itemPath = z.tuple([z.string().min(1), z.string().min(1)]);

const itemFields = {
  title: z.string().trim().min(1).max(100),
  hint: z.string().trim().max(200),
  path: itemPath,
};

export const itemCreated = z.object({
  ...base,
  type: z.literal('item.created'),
  payload: z.object({ ...itemFields, hint: itemFields.hint.optional() }).strict(),
});

export const itemUpdated = z.object({
  ...base,
  type: z.literal('item.updated'),
  payload: z
    .object({
      title: itemFields.title.optional(),
      hint: itemFields.hint.optional(),
      path: itemFields.path.optional(),
    })
    .strict()
    .refine((p) => Object.keys(p).length > 0, 'item.updated needs at least one field'),
});

export const itemDeleted = z.object({ ...base, type: z.literal('item.deleted'), payload: empty });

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

export const grocryEvent = z.discriminatedUnion('type', [
  itemCreated,
  itemUpdated,
  itemDeleted,
  listItemAdded,
  listItemChecked,
  listItemRemoved,
]);

export type GrocryEvent = z.infer<typeof grocryEvent>;
export type GrocryEventType = GrocryEvent['type'];
export type EventOf<T extends GrocryEventType> = Extract<GrocryEvent, { type: T }>;

export function parseEvent(input: unknown): GrocryEvent {
  return grocryEvent.parse(input);
}

export function safeParseEvent(input: unknown) {
  return grocryEvent.safeParse(input);
}
