import {
  DEFAULT_LIST_ID,
  ONE_OFF_PATH,
  encodeHlc,
  reduce,
  seedItems,
  type GrocryEvent,
} from '@grocry/shared';
import { describe, expect, it } from 'vitest';
import {
  countOnList,
  deletedItemsAt,
  groupedList,
  itemsAt,
  onListIds,
  searchItems,
} from './view.js';

let n = 0;
type EmptyEventType = 'list.item_added' | 'item.deleted' | 'item.purged';
const add = (itemId: string, type: EmptyEventType = 'list.item_added'): GrocryEvent => ({
  id: `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`,
  type,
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

describe('one-off items', () => {
  const id = 'custom.candles';
  const created = {
    ...add(id),
    type: 'item.created',
    payload: { title: 'Birthday candles', path: [...ONE_OFF_PATH] },
  } as GrocryEvent;
  const state = reduce([created, add(id), add('fruit-veg.fruit.bananas')], seedItems);

  it('are listed last, in their own group', () => {
    expect(groupedList(state).map((g) => g.title)).toEqual(['Fruit & Veg', 'One off']);
    expect(countOnList(state, ONE_OFF_PATH[0])).toBe(1);
  });

  it('are not offered in search', () => {
    expect(searchItems(state, 'birthday candles').map((r) => r.item.id)).not.toContain(id);
  });
});

describe('deletedItemsAt', () => {
  it('lists only restorable items at the path, alphabetically', () => {
    const state = reduce(
      [
        add('tins-jars.tinned-veg.chickpeas', 'item.deleted'),
        add('tins-jars.tinned-veg.baked-beans', 'item.deleted'),
        add('tins-jars.tinned-veg.tinned-sweetcorn', 'item.purged'),
        add('fruit-veg.fruit.bananas', 'item.deleted'),
      ],
      seedItems,
    );
    const ids = (items: { id: string }[]) => items.map((i) => i.id);
    expect(ids(deletedItemsAt(state, 'tins-jars', 'tinned-veg'))).toEqual([
      'tins-jars.tinned-veg.baked-beans',
      'tins-jars.tinned-veg.chickpeas',
    ]);
    const active = ids(itemsAt(state, 'tins-jars', 'tinned-veg'));
    expect(active).not.toContain('tins-jars.tinned-veg.tinned-sweetcorn');
    expect(active).not.toContain('tins-jars.tinned-veg.chickpeas');
  });
});

describe('searchItems', () => {
  const state = reduce([], seedItems);
  const titles = (q: string) => searchItems(state, q).map((r) => r.item.title);

  it('returns nothing for an empty query', () => {
    expect(searchItems(state, '   ')).toEqual([]);
  });

  it('ranks title prefix matches first', () => {
    expect(titles('ban')[0]).toBe('Bananas');
    // Items with 'milk' in the title rank above ones that only match by category.
    const milk = titles('milk');
    const split = milk.findIndex((t) => !/milk/i.test(t));
    const titleMatches = split === -1 ? milk : milk.slice(0, split);
    const otherMatches = split === -1 ? [] : milk.slice(split);
    expect(titleMatches.length).toBeGreaterThanOrEqual(5);
    expect(otherMatches.every((t) => !/milk/i.test(t))).toBe(true);
  });

  it('matches every word across title, hint and catalogue path', () => {
    expect(titles('beans tomato')).toContain('Baked beans');
    expect(titles('beans tomato')).not.toContain('Kidney beans');
  });

  it('ignores case and accents', () => {
    expect(titles('CREME FRAICHE')).toContain('Crème fraîche');
  });

  it('includes where the item lives', () => {
    expect(searchItems(state, 'danish')[0]).toMatchObject({
      item: { id: 'bakery.pastry.danish' },
      where: 'Bakery › Pastry & cakes',
    });
  });

  it('skips deleted items and caps results', () => {
    const deleted = reduce(
      [
        {
          id: '00000000-0000-4000-8000-999999999999',
          type: 'item.deleted',
          listId: DEFAULT_LIST_ID,
          itemId: 'fruit-veg.fruit.bananas',
          payload: {},
          ts: encodeHlc({ wall: 1, counter: 0, node: 'a' }),
          clientId: 'a',
        },
      ],
      seedItems,
    );
    expect(searchItems(deleted, 'bananas')).toEqual([]);
    expect(searchItems(state, 'a', 5)).toHaveLength(5);
  });
});
