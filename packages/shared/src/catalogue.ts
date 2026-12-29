import seedData from './seed.json' with { type: 'json' };
import type { SeedItem } from './reducer.js';

/**
 * UK seed catalogue (GRCY-08): Category > Subcategory > Item.
 *
 * IDs are stable: never rename or reuse an ID, because events reference it.
 * Seed items are not events; edits and deletions are events that override them.
 */

export interface Subcategory {
  id: string;
  title: string;
}

export interface Category {
  id: string;
  title: string;
  /** Tint for the category tile and fallback for its items (hex). */
  color: string;
  subcategories: Subcategory[];
}

interface SeedFile {
  version: number;
  categories: {
    id: string;
    title: string;
    color: string;
    subcategories: {
      id: string;
      title: string;
      items: { id: string; title: string; hint?: string; colors: string[] }[];
    }[];
  }[];
}

const data = seedData as SeedFile;

export const SEED_VERSION = data.version;

/** Category tree without items, for drill-down navigation. */
export const categories: readonly Category[] = data.categories.map((c) => ({
  id: c.id,
  title: c.title,
  color: c.color,
  subcategories: c.subcategories.map((s) => ({ id: s.id, title: s.title })),
}));

/** Flat list of seed items with their catalogue path. */
export const seedItems: readonly SeedItem[] = data.categories.flatMap((c) =>
  c.subcategories.flatMap((s) =>
    s.items.map((i) => ({
      id: i.id,
      title: i.title,
      ...(i.hint ? { hint: i.hint } : {}),
      colors: i.colors,
      path: [c.id, s.id] as const,
    })),
  ),
);

export function findCategory(categoryId: string): Category | undefined {
  return categories.find((c) => c.id === categoryId);
}

export function findSubcategory(
  categoryId: string,
  subcategoryId: string,
): Subcategory | undefined {
  return findCategory(categoryId)?.subcategories.find((s) => s.id === subcategoryId);
}

/** Whether a path points to an existing category and subcategory. */
export function isValidPath(path: readonly [string, string]): boolean {
  return findSubcategory(path[0], path[1]) !== undefined;
}

/**
 * Reserved path of one-off items: typed in for a single shop and never offered
 * in the catalogue. It is not a category, so `isValidPath` rejects it. Stored in
 * events, so it must never change.
 */
export const ONE_OFF_PATH: readonly [string, string] = ['one-off', 'one-off'];

export function isOneOff(item: { path: readonly [string, string] }): boolean {
  return item.path[0] === ONE_OFF_PATH[0];
}

/**
 * Tile colours for an item: its own (one colour or a two-stop gradient),
 * falling back to its category colour, e.g. for custom items.
 */
export function itemColors(item: {
  colors: readonly string[];
  path: readonly [string, string];
}): readonly string[] {
  if (item.colors.length > 0) return item.colors;
  const color = findCategory(item.path[0])?.color;
  return color ? [color] : [];
}
