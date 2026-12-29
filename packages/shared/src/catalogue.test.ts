import { describe, expect, it } from 'vitest';
import {
  ONE_OFF_PATH,
  categories,
  findCategory,
  isValidPath,
  itemColors,
  seedItems,
} from './catalogue.js';
import { DEFAULT_LIST_ID, grocryEvent } from './events.js';
import { encodeHlc } from './hlc.js';

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const ITEM_ID = /^[a-z0-9-]+\.[a-z0-9-]+\.[a-z0-9-]+$/;

describe('seed catalogue', () => {
  it('has about 15 categories, each with subcategories and items', () => {
    expect(categories.length).toBeGreaterThanOrEqual(12);
    expect(categories.length).toBeLessThanOrEqual(20);
    for (const c of categories) {
      expect(c.subcategories.length, c.id).toBeGreaterThan(0);
      for (const s of c.subcategories) {
        expect(
          seedItems.some((i) => i.path[0] === c.id && i.path[1] === s.id),
          `${c.id}/${s.id}`,
        ).toBe(true);
      }
    }
  });

  it('uses slug ids, unique within each level', () => {
    const catIds = categories.map((c) => c.id);
    expect(new Set(catIds).size).toBe(catIds.length);
    for (const c of categories) {
      expect(c.id).toMatch(SLUG);
      const subIds = c.subcategories.map((s) => s.id);
      expect(new Set(subIds).size, c.id).toBe(subIds.length);
      for (const id of subIds) expect(id).toMatch(SLUG);
    }
  });

  it('has globally unique item ids', () => {
    const ids = seedItems.map((i) => i.id);
    const dupes = ids.filter((id, i) => ids.indexOf(id) !== i);
    expect(dupes).toEqual([]);
    for (const id of ids) expect(id).toMatch(ITEM_ID);
  });

  it('places every item at a valid path', () => {
    for (const i of seedItems) expect(isValidPath(i.path), i.id).toBe(true);
  });

  it('has non-empty titles at every level', () => {
    for (const c of categories) {
      expect(c.title.trim()).not.toBe('');
      for (const s of c.subcategories) expect(s.title.trim()).not.toBe('');
    }
  });

  it('has items that would pass event validation', () => {
    for (const i of seedItems) {
      const result = grocryEvent.safeParse({
        id: '0193f4a2-7c1e-7b3a-9f00-5d2c8e1a4b6f',
        type: 'item.created',
        listId: DEFAULT_LIST_ID,
        itemId: i.id,
        ts: encodeHlc({ wall: 1, counter: 0, node: 'seed' }),
        clientId: 'seed',
        payload: { title: i.title, hint: i.hint, path: [...i.path] },
      });
      expect(result.success, i.id).toBe(true);
    }
  });

  it('gives every category a colour and every item one or two', () => {
    const HEX = /^#[0-9a-f]{6}$/;
    for (const c of categories) expect(c.color, c.id).toMatch(HEX);
    for (const i of seedItems) {
      expect(i.colors?.length, i.id).toBeGreaterThanOrEqual(1);
      expect(i.colors?.length, i.id).toBeLessThanOrEqual(2);
      for (const color of i.colors ?? []) expect(color, i.id).toMatch(HEX);
    }
  });

  it('falls back to the category colour for items without their own', () => {
    const dairy = categories.find((c) => c.id === 'dairy-eggs')!;
    expect(itemColors({ colors: [], path: ['dairy-eggs', 'milk'] })).toEqual([dairy.color]);
    expect(itemColors({ colors: ['#ffffff', '#f2c230'], path: ['dairy-eggs', 'milk'] })).toEqual([
      '#ffffff',
      '#f2c230',
    ]);
    expect(itemColors({ colors: [], path: ['nope', 'nope'] })).toEqual([]);
  });

  it('rejects unknown paths', () => {
    expect(isValidPath(['bakery', 'nope'])).toBe(false);
    expect(isValidPath(['nope', 'bread'])).toBe(false);
    // Reserved for one-off items, so no category may use it.
    expect(findCategory(ONE_OFF_PATH[0])).toBeUndefined();
    expect(isValidPath(ONE_OFF_PATH)).toBe(false);
  });
});
