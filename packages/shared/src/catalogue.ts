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
  subcategories: Subcategory[];
}

interface SeedFile {
  version: number;
  categories: {
    id: string;
    title: string;
    subcategories: {
      id: string;
      title: string;
      items: { id: string; title: string; hint?: string }[];
    }[];
  }[];
}

const data = seedData as SeedFile;

export const SEED_VERSION = data.version;

/** Category tree without items, for drill-down navigation. */
export const categories: readonly Category[] = data.categories.map((c) => ({
  id: c.id,
  title: c.title,
  subcategories: c.subcategories.map((s) => ({ id: s.id, title: s.title })),
}));

/** Flat list of seed items with their catalogue path. */
export const seedItems: readonly SeedItem[] = data.categories.flatMap((c) =>
  c.subcategories.flatMap((s) =>
    s.items.map((i) => ({
      id: i.id,
      title: i.title,
      ...(i.hint ? { hint: i.hint } : {}),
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
