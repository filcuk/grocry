import { describe, expect, it } from 'vitest';
import { DEFAULT_LIST_ID, type GrocryEvent } from './events.js';
import { encodeHlc } from './hlc.js';
import {
  activeItems,
  completedItems,
  deletedItems,
  listItems,
  mergeEvents,
  reduce,
  type SeedItem,
} from './reducer.js';

const seed: SeedItem[] = [
  { id: 'bakery.pastry.danish', title: 'Danish', path: ['bakery', 'pastry'] },
  { id: 'tins.fish.sardines', title: 'Sardines', hint: 'In oil', path: ['tins', 'fish'] },
];

let n = 0;
type Body = { type: GrocryEvent['type']; itemId?: string; payload: object };
function ev(wall: number, body: Body, node = 'a'): GrocryEvent {
  n++;
  return {
    id: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`,
    listId: DEFAULT_LIST_ID,
    ts: encodeHlc({ wall, counter: 0, node }),
    clientId: node,
    ...body,
  } as GrocryEvent;
}

const add = (wall: number, itemId: string, node?: string) =>
  ev(wall, { type: 'list.item_added', itemId, payload: {} }, node);
const check = (wall: number, itemId: string, node?: string) =>
  ev(wall, { type: 'list.item_checked', itemId, payload: {} }, node);
const remove = (wall: number, itemId: string, node?: string) =>
  ev(wall, { type: 'list.item_removed', itemId, payload: {} }, node);
const clearHistory = (wall: number, node?: string) =>
  ev(wall, { type: 'list.history_cleared', payload: {} }, node);
const completed = (events: GrocryEvent[]) =>
  completedItems(reduce(events, seed), DEFAULT_LIST_ID).map((c) => c.itemId);

function snapshot(events: GrocryEvent[]) {
  const s = reduce(events, seed);
  return {
    items: [...s.items.values()].sort((a, b) => a.id.localeCompare(b.id)),
    list: listItems(s, DEFAULT_LIST_ID),
  };
}

function permutations<T>(xs: T[]): T[][] {
  if (xs.length <= 1) return [xs];
  return xs.flatMap((x, i) =>
    permutations([...xs.slice(0, i), ...xs.slice(i + 1)]).map((p) => [x, ...p]),
  );
}

describe('reduce', () => {
  it('starts from the seed', () => {
    const s = reduce([], seed);
    expect(activeItems(s).map((i) => i.id)).toEqual(seed.map((i) => i.id));
    expect(s.items.get('tins.fish.sardines')).toMatchObject({ hint: 'In oil', source: 'seed' });
  });

  it('is independent of input order', () => {
    const events = [
      ev(1, {
        type: 'item.created',
        itemId: 'custom.1',
        payload: { title: 'Oat milk', path: ['dairy', 'milk'] },
      }),
      add(2, 'custom.1'),
      ev(3, { type: 'item.updated', itemId: 'custom.1', payload: { title: 'Oatly' } }, 'b'),
      add(3, 'bakery.pastry.danish'),
      check(4, 'custom.1', 'b'),
    ];
    const expected = snapshot(events);
    for (const p of permutations(events)) expect(snapshot(p)).toEqual(expected);
  });

  it('is idempotent for duplicate events', () => {
    const events = [add(1, 'bakery.pastry.danish'), check(2, 'bakery.pastry.danish')];
    expect(snapshot([...events, ...events, events[0]!])).toEqual(snapshot(events));
  });

  it('merges logs as a set union', () => {
    const a = [add(1, 'bakery.pastry.danish')];
    const b = [add(2, 'tins.fish.sardines', 'b')];
    expect(mergeEvents(a, b, a, b)).toEqual([...a, ...b]);
  });

  it('resolves field conflicts by last writer, field by field', () => {
    const s = reduce(
      [
        ev(
          5,
          { type: 'item.updated', itemId: 'tins.fish.sardines', payload: { title: 'Late' } },
          'b',
        ),
        ev(3, { type: 'item.updated', itemId: 'tins.fish.sardines', payload: { title: 'Early' } }),
        ev(4, {
          type: 'item.updated',
          itemId: 'tins.fish.sardines',
          payload: { hint: 'In tomato' },
        }),
      ],
      seed,
    );
    expect(s.items.get('tins.fish.sardines')).toMatchObject({ title: 'Late', hint: 'In tomato' });
  });

  it('breaks timestamp ties by node id', () => {
    const fromA = ev(
      7,
      { type: 'item.updated', itemId: 'tins.fish.sardines', payload: { title: 'A' } },
      'a',
    );
    const fromB = ev(
      7,
      { type: 'item.updated', itemId: 'tins.fish.sardines', payload: { title: 'B' } },
      'b',
    );
    expect(reduce([fromB, fromA], seed).items.get('tins.fish.sardines')?.title).toBe('B');
    expect(reduce([fromA, fromB], seed).items.get('tins.fish.sardines')?.title).toBe('B');
  });

  it('overrides seed items with edits and deletions', () => {
    const s = reduce(
      [
        ev(1, {
          type: 'item.updated',
          itemId: 'bakery.pastry.danish',
          payload: { hint: 'Apricot' },
        }),
        ev(2, { type: 'item.deleted', itemId: 'tins.fish.sardines', payload: {} }),
      ],
      seed,
    );
    expect(s.items.get('bakery.pastry.danish')).toMatchObject({ hint: 'Apricot', source: 'seed' });
    expect(activeItems(s).map((i) => i.id)).toEqual(['bakery.pastry.danish']);
  });

  it('ignores updates to unknown items', () => {
    const s = reduce(
      [ev(1, { type: 'item.updated', itemId: 'ghost', payload: { title: 'X' } })],
      seed,
    );
    expect(s.items.has('ghost')).toBe(false);
  });
});

describe('item colours', () => {
  const colored: SeedItem[] = [{ ...seed[0]!, colors: ['#d8a531'] }];
  const danish = 'bakery.pastry.danish';
  const setColors = (wall: number, colors: string[]) =>
    ev(wall, { type: 'item.updated', itemId: danish, payload: { colors } });
  const colorsOf = (events: GrocryEvent[], id = danish) =>
    reduce(events, colored).items.get(id)?.colors;

  it('overrides seed colours, last writer wins', () => {
    const events = [setColors(2, ['#3f9a3f', '#f2c230']), setColors(1, ['#d93a2b'])];
    expect(colorsOf(events)).toEqual(['#3f9a3f', '#f2c230']);
    expect(colorsOf([...events].reverse())).toEqual(['#3f9a3f', '#f2c230']);
  });

  it('clears colours with an empty list and leaves them alone on other edits', () => {
    expect(colorsOf([setColors(1, [])])).toEqual([]);
    expect(
      colorsOf([ev(1, { type: 'item.updated', itemId: danish, payload: { title: 'X' } })]),
    ).toEqual(['#d8a531']);
  });

  it('takes colours when an item is created', () => {
    const payload = { title: 'Oatly', path: ['dairy', 'milk'] };
    const create = (extra: object) =>
      ev(1, { type: 'item.created', itemId: 'custom.1', payload: { ...payload, ...extra } });
    expect(colorsOf([create({ colors: ['#8cc4ea'] })], 'custom.1')).toEqual(['#8cc4ea']);
    expect(colorsOf([create({})], 'custom.1')).toEqual([]);
  });
});

describe('item icons', () => {
  const danish = 'bakery.pastry.danish';
  const setIcon = (wall: number, icon: string) =>
    ev(wall, { type: 'item.updated', itemId: danish, payload: { icon } });
  const iconOf = (events: GrocryEvent[], id = danish) => reduce(events, seed).items.get(id)?.icon;

  it('is unset until chosen, then last writer wins', () => {
    expect(iconOf([])).toBeUndefined();
    expect(iconOf([setIcon(2, '1F36A'), setIcon(1, '1F950')])).toBe('1F36A');
    expect(iconOf([setIcon(1, '1F950'), setIcon(2, '')])).toBe('');
  });

  it('takes an icon when an item is created', () => {
    const payload = { title: 'Oatly', path: ['dairy', 'milk'], icon: '1F95B' };
    expect(iconOf([ev(1, { type: 'item.created', itemId: 'custom.1', payload })], 'custom.1')).toBe(
      '1F95B',
    );
  });
});

describe('deleted items', () => {
  const id = 'tins.fish.sardines';
  const item = (type: GrocryEvent['type'], wall: number, itemId = id) =>
    ev(wall, { type, itemId, payload: {} });
  const rename = (wall: number) =>
    ev(wall, { type: 'item.updated', itemId: id, payload: { title: 'Pilchards' } });
  const deletedIds = (events: GrocryEvent[]) => deletedItems(reduce(events, seed)).map((i) => i.id);
  const isActive = (events: GrocryEvent[]) =>
    activeItems(reduce(events, seed)).some((i) => i.id === id);

  it('restores an item with its edits', () => {
    const deleted = [rename(1), item('item.deleted', 2)];
    expect(deletedIds(deleted)).toEqual([id]);

    const restored = [...deleted, item('item.restored', 3)];
    expect(deletedIds(restored)).toEqual([]);
    expect(reduce(restored, seed).items.get(id)).toMatchObject({
      title: 'Pilchards',
      hint: 'In oil',
      deleted: false,
    });
  });

  it('puts a restored item back on the list if it was there', () => {
    const events = [add(1, id), item('item.deleted', 2), item('item.restored', 3)];
    expect(listItems(reduce(events, seed), DEFAULT_LIST_ID).map((e) => e.itemId)).toEqual([id]);
  });

  it('hides an item deleted forever everywhere', () => {
    const events = [add(1, id), item('item.deleted', 2), item('item.purged', 3)];
    expect(deletedIds(events)).toEqual([]);
    expect(isActive(events)).toBe(false);
    expect(listItems(reduce(events, seed), DEFAULT_LIST_ID)).toEqual([]);
  });

  it('lets the later of restore and delete forever win, in any arrival order', () => {
    const start = [rename(1), item('item.deleted', 2)];
    const purgeLast = [...start, item('item.restored', 3), item('item.purged', 4)];
    for (const p of permutations(purgeLast)) {
      expect(isActive(p)).toBe(false);
      expect(deletedIds(p)).toEqual([]);
    }
    const restoreLast = [...start, item('item.purged', 3), item('item.restored', 4)];
    for (const p of permutations(restoreLast)) expect(isActive(p)).toBe(true);
    // Deleting again after a restore makes it restorable again.
    expect(deletedIds([...restoreLast, item('item.deleted', 5)])).toEqual([id]);
  });

  it('ignores unknown items', () => {
    const events = [item('item.restored', 1, 'custom.x'), item('item.purged', 2, 'custom.x')];
    expect(reduce(events, seed).items.has('custom.x')).toBe(false);
  });

  it('brings a purged item back when it is created again', () => {
    const payload = { title: 'New', path: ['tins', 'fish'] };
    const events = [
      item('item.purged', 1),
      ev(2, { type: 'item.created', itemId: id, payload }),
      item('item.deleted', 3),
    ];
    expect(deletedIds(events)).toEqual([id]);
  });
});

describe('shopping list', () => {
  it('removes checked items from the list but keeps them in the catalogue', () => {
    const s = reduce([add(1, 'bakery.pastry.danish'), check(2, 'bakery.pastry.danish')], seed);
    expect(listItems(s, DEFAULT_LIST_ID)).toEqual([]);
    expect(s.items.get('bakery.pastry.danish')?.deleted).toBe(false);
  });

  it('lists items oldest first and allows re-adding after a check', () => {
    const s = reduce(
      [
        add(1, 'tins.fish.sardines'),
        check(2, 'tins.fish.sardines'),
        add(3, 'bakery.pastry.danish'),
        add(4, 'tins.fish.sardines'),
        add(5, 'bakery.pastry.danish'),
      ],
      seed,
    );
    expect(listItems(s, DEFAULT_LIST_ID).map((e) => e.itemId)).toEqual([
      'bakery.pastry.danish',
      'tins.fish.sardines',
    ]);
  });

  it('applies the later of a concurrent add and check', () => {
    const later = reduce(
      [check(2, 'bakery.pastry.danish', 'b'), add(1, 'bakery.pastry.danish')],
      seed,
    );
    expect(listItems(later, DEFAULT_LIST_ID)).toEqual([]);
  });

  it('handles list.item_removed like a check', () => {
    const s = reduce(
      [
        add(1, 'bakery.pastry.danish'),
        ev(2, { type: 'list.item_removed', itemId: 'bakery.pastry.danish', payload: {} }),
      ],
      seed,
    );
    expect(listItems(s, DEFAULT_LIST_ID)).toEqual([]);
  });

  it('hides deleted items from the list', () => {
    const s = reduce(
      [
        add(1, 'tins.fish.sardines'),
        ev(2, { type: 'item.deleted', itemId: 'tins.fish.sardines', payload: {} }),
      ],
      seed,
    );
    expect(listItems(s, DEFAULT_LIST_ID)).toEqual([]);
  });
});

describe('completed items', () => {
  const danish = 'bakery.pastry.danish';
  const sardines = 'tins.fish.sardines';

  it('lists checked-off items, most recent first', () => {
    const events = [add(1, danish), add(2, sardines), check(3, danish), check(4, sardines)];
    expect(completed(events)).toEqual([sardines, danish]);
    const [first] = completedItems(reduce(events, seed), DEFAULT_LIST_ID);
    expect(first).toMatchObject({ itemId: sardines, item: { title: 'Sardines' } });
  });

  it('drops an item once it is added back', () => {
    expect(completed([add(1, danish), check(2, danish), add(3, danish)])).toEqual([]);
  });

  it('uses the latest check-off after re-adding', () => {
    const events = [
      add(1, danish),
      check(2, danish),
      add(3, sardines),
      check(4, sardines),
      add(5, danish),
      check(6, danish),
    ];
    expect(completed(events)).toEqual([danish, sardines]);
  });

  it('ignores items removed without checking, and checks of items not on the list', () => {
    expect(completed([add(1, danish), remove(2, danish), check(3, sardines)])).toEqual([]);
  });

  it('clears history up to the clear event only', () => {
    const events = [
      add(1, danish),
      check(2, danish),
      clearHistory(3),
      add(4, sardines),
      check(5, sardines),
    ];
    expect(completed(events)).toEqual([sardines]);
  });

  it('applies a later clear even if a check-off arrives late (offline device)', () => {
    const offlineCheck = check(2, danish, 'b');
    const events = [add(1, danish), clearHistory(3)];
    expect(completed([...events, offlineCheck])).toEqual([]);
    expect(completed([offlineCheck, ...events])).toEqual([]);
  });

  it('hides deleted items', () => {
    const events = [
      add(1, danish),
      check(2, danish),
      ev(3, { type: 'item.deleted', itemId: danish, payload: {} }),
    ];
    expect(completed(events)).toEqual([]);
  });

  it('is independent of input order', () => {
    const events = [
      add(1, danish),
      add(2, sardines),
      check(3, danish),
      clearHistory(4),
      check(5, sardines),
    ];
    const expected = completed(events);
    for (const p of permutations(events)) expect(completed(p)).toEqual(expected);
  });
});
