import { readdirSync } from 'node:fs';
import { seedItems } from '@grocry/shared';
import { describe, expect, it } from 'vitest';
import { iconItems, itemIcon } from './itemIcons.js';

const mappedIds = Object.values(iconItems).flat();

describe('item icons', () => {
  it('maps only existing seed items, each once', () => {
    const seedIds = new Set(seedItems.map((i) => i.id));
    expect(mappedIds.filter((id) => !seedIds.has(id))).toEqual([]);
    expect(new Set(mappedIds).size).toBe(mappedIds.length);
  });

  it('has exactly one file per mapped icon', () => {
    const files = readdirSync(new URL('../../static/item-icons/', import.meta.url))
      .filter((f) => f.endsWith('.svg'))
      .map((f) => f.slice(0, -'.svg'.length));
    expect(files.sort()).toEqual(Object.keys(iconItems).sort());
  });

  it('looks up icons by item id', () => {
    expect(itemIcon('fruit-veg.fruit.apples')).toBe('1F34E');
    expect(itemIcon('dairy-eggs.cheese.feta')).toBe(itemIcon('dairy-eggs.cheese.cheddar'));
  });

  it('leaves unmatched and custom items without an icon', () => {
    expect(itemIcon('fruit-veg.vegetables.courgettes')).toBeUndefined();
    expect(itemIcon('0193f4a2-7c1e-7b3a-9f00-5d2c8e1a4b6f')).toBeUndefined();
  });
});
