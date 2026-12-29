import { describe, expect, it } from 'vitest';
import { DEFAULT_LIST_ID, type GrocryEvent } from './events.js';
import { encodeHlc } from './hlc.js';
import { activeItems, listItems, mergeEvents, reduce, type SeedItem } from './reducer.js';

const seed: SeedItem[] = [
  { id: 'bakery.pastry.danish', title: 'Danish', path: ['bakery', 'pastry'] },
  { id: 'tins.fish.sardines', title: 'Sardines', hint: 'In oil', path: ['tins', 'fish'] },
];

let n = 0;
type Body = Pick<GrocryEvent, 'type' | 'itemId' | 'payload'>;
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
