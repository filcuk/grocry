import { DEFAULT_LIST_ID, encodeHlc, reduce, seedItems, type GrocryEvent } from '@grocry/shared';
import { describe, expect, it } from 'vitest';
import { countOnList, groupedList, itemsAt, onListIds } from './view.js';

let n = 0;
const add = (itemId: string): GrocryEvent => ({
  id: `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`,
  type: 'list.item_added',
  listId: DEFAULT_LIST_ID,
  itemId,
  payload: {},
  ts: encodeHlc({ wall: n, counter: 0, node: 'a' }),
  clientId: 'a',
});

describe('view helpers', () => {
  const state = reduce(
    [
      add('tins-jars.tinned-veg.baked-beans'),
      add('fruit-veg.fruit.bananas'),
      add('tins-jars.tinned-veg.chickpeas'),
    ],
    seedItems,
  );

  it('groups the list by category in catalogue order', () => {
    expect(groupedList(state).map((g) => [g.category?.id, g.rows.map((r) => r.itemId)])).toEqual([
      ['fruit-veg', ['fruit-veg.fruit.bananas']],
      ['tins-jars', ['tins-jars.tinned-veg.baked-beans', 'tins-jars.tinned-veg.chickpeas']],
    ]);
  });

  it('counts list items per category and subcategory', () => {
    expect(countOnList(state, 'tins-jars')).toBe(2);
    expect(countOnList(state, 'tins-jars', 'soups')).toBe(0);
    expect(onListIds(state).has('fruit-veg.fruit.bananas')).toBe(true);
  });

  it('lists items at a path alphabetically', () => {
    const titles = itemsAt(state, 'tins-jars', 'tinned-veg').map((i) => i.title);
    expect(titles).toEqual([...titles].sort((a, b) => a.localeCompare(b, 'en-GB')));
    expect(titles).toContain('Baked beans');
  });
});
