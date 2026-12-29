import { describe, expect, it } from 'vitest';
import { DEFAULT_LIST_ID, parseEvent, safeParseEvent } from './events.js';
import { encodeHlc } from './hlc.js';

const base = {
  id: '0193f4a2-7c1e-7b3a-9f00-5d2c8e1a4b6f',
  listId: DEFAULT_LIST_ID,
  itemId: 'bakery.pastry.danish',
  ts: encodeHlc({ wall: 1_766_000_000_000, counter: 0, node: 'client-a' }),
  clientId: 'client-a',
};

const listOnly = { id: base.id, listId: base.listId, ts: base.ts, clientId: base.clientId };

describe('event schema', () => {
  it('accepts every event type', () => {
    const events = [
      { ...base, type: 'item.created', payload: { title: 'Danish', path: ['bakery', 'pastry'] } },
      { ...base, type: 'item.updated', payload: { hint: 'Apricot' } },
      { ...base, type: 'item.deleted', payload: {} },
      { ...base, type: 'item.restored', payload: {} },
      { ...base, type: 'item.purged', payload: {} },
      { ...base, type: 'list.item_added', payload: {} },
      { ...base, type: 'list.item_checked', payload: {} },
      { ...base, type: 'list.item_removed', payload: {} },
      { ...base, type: 'list.history_cleared', payload: {} },
    ];
    for (const e of events) expect(parseEvent(e).type).toBe(e.type);
  });

  it('accepts list-level events without an itemId', () => {
    expect(
      parseEvent({ ...listOnly, type: 'list.history_cleared', payload: {} }),
    ).not.toHaveProperty('itemId');
  });

  it('requires an itemId on item events', () => {
    expect(safeParseEvent({ ...listOnly, type: 'list.item_added', payload: {} }).success).toBe(
      false,
    );
  });

  it('trims item titles', () => {
    const e = parseEvent({
      ...base,
      type: 'item.created',
      payload: { title: '  Danish  ', path: ['bakery', 'pastry'] },
    });
    expect(e.type === 'item.created' && e.payload.title).toBe('Danish');
  });

  it('accepts up to two colours, or none to use the category colour', () => {
    for (const colors of [[], ['#d93a2b'], ['#d93a2b', '#f2c230']]) {
      expect(safeParseEvent({ ...base, type: 'item.updated', payload: { colors } }).success).toBe(
        true,
      );
    }
  });

  it('accepts icon codes, or an empty string for no icon', () => {
    for (const icon of ['', '1F34E', '1F34B-200D-1F7E9']) {
      expect(safeParseEvent({ ...base, type: 'item.updated', payload: { icon } }).success).toBe(
        true,
      );
    }
  });

  it.each([
    ['unknown type', { ...base, type: 'item.exploded', payload: {} }],
    ['bad uuid', { ...base, id: 'x', type: 'item.deleted', payload: {} }],
    ['missing listId', { ...base, listId: '', type: 'item.deleted', payload: {} }],
    ['bad ts', { ...base, ts: '123', type: 'item.deleted', payload: {} }],
    ['empty update', { ...base, type: 'item.updated', payload: {} }],
    ['blank title', { ...base, type: 'item.created', payload: { title: ' ', path: ['a', 'b'] } }],
    ['short path', { ...base, type: 'item.created', payload: { title: 'X', path: ['a'] } }],
    [
      'three colours',
      {
        ...base,
        type: 'item.updated',
        payload: { colors: ['#000000', '#111111', '#222222'] },
      },
    ],
    [
      'a colour that is not hex',
      { ...base, type: 'item.updated', payload: { colors: ['red; --x: 1'] } },
    ],
    ['an icon path', { ...base, type: 'item.updated', payload: { icon: '../x' } }],
    ['extra payload', { ...base, type: 'list.item_added', payload: { qty: 2 } }],
  ])('rejects %s', (_, input) => {
    expect(safeParseEvent(input).success).toBe(false);
  });
});
