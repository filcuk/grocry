import { readdirSync } from 'node:fs';
import { itemIconCode, seedItems } from '@grocry/shared';
import { describe, expect, it } from 'vitest';
import { iconGroups } from './iconCatalogue.js';
import { defaultIcon, iconItems, itemIcon } from './itemIcons.js';

const mappedIds = Object.values(iconItems).flat();
const icons = iconGroups.flatMap((g) => g.icons);

describe('icon catalogue', () => {
  it('has exactly one file per icon', () => {
    const files = readdirSync(new URL('../../static/item-icons/', import.meta.url))
      .filter((f) => f.endsWith('.svg'))
      .map((f) => f.slice(0, -'.svg'.length));
    expect(files.sort()).toEqual(icons.map((i) => i.code).sort());
  });

  it('has valid codes and unique names', () => {
    for (const i of icons) expect(itemIconCode.safeParse(i.code).success, i.name).toBe(true);
    expect(new Set(icons.map((i) => i.name)).size).toBe(icons.length);
  });
});

describe('item icons', () => {
  it('maps only existing seed items, each once, to bundled icons', () => {
    const seedIds = new Set(seedItems.map((i) => i.id));
    expect(mappedIds.filter((id) => !seedIds.has(id))).toEqual([]);
    expect(new Set(mappedIds).size).toBe(mappedIds.length);
    const codes = new Set(icons.map((i) => i.code));
    expect(Object.keys(iconItems).filter((code) => !codes.has(code))).toEqual([]);
  });

  it('uses the default for seed items and none for others', () => {
    expect(itemIcon({ id: 'fruit-veg.fruit.apples' })).toBe('1F34E');
    expect(defaultIcon('dairy-eggs.cheese.feta')).toBe(defaultIcon('dairy-eggs.cheese.cheddar'));
    expect(itemIcon({ id: 'fruit-veg.vegetables.courgettes' })).toBeUndefined();
    expect(itemIcon({ id: 'custom.1' })).toBeUndefined();
  });

  it('prefers the chosen icon, including none', () => {
    expect(itemIcon({ id: 'custom.1', icon: '1F352' })).toBe('1F352');
    expect(itemIcon({ id: 'fruit-veg.fruit.apples', icon: '' })).toBeUndefined();
  });

  it('shows nothing for an icon this version does not have', () => {
    expect(itemIcon({ id: 'fruit-veg.fruit.apples', icon: '1F9FF' })).toBeUndefined();
  });
});
