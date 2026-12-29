import { DEFAULT_LIST_ID, encodeHlc, reduce, seedItems, type GrocryEvent } from '@grocry/shared';
import { get } from 'svelte/store';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RecentChecks, UNDO_MS } from './recentChecks.js';
import { groupedList } from './view.js';

const APPLES = 'fruit-veg.fruit.apples';
const PEARS = 'fruit-veg.fruit.pears';

describe('RecentChecks', () => {
  let events: GrocryEvent[];
  let recent: RecentChecks;
  let fail: boolean;

  const emit = (type: 'list.item_added' | 'list.item_checked' | 'item.deleted', itemId: string) => {
    if (fail) return Promise.reject(new Error('Storage failure'));
    const n = events.length + 1;
    const event = {
      id: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`,
      type,
      listId: DEFAULT_LIST_ID,
      itemId,
      payload: {},
      ts: encodeHlc({ wall: n, counter: 0, node: 'a' }),
      clientId: 'a',
    } as const;
    events.push(event);
    return Promise.resolve(event as never);
  };

  const rows = () =>
    groupedList(reduce(events, seedItems), get(recent.held)).flatMap((g) =>
      g.rows.map((r) => [r.itemId, r.checked]),
    );
  const row = (itemId: string) =>
    groupedList(reduce(events, seedItems), get(recent.held))
      .flatMap((g) => g.rows)
      .find((r) => r.itemId === itemId)!;

  beforeEach(async () => {
    vi.useFakeTimers();
    events = [];
    fail = false;
    recent = new RecentChecks({
      checkOff: (id) => emit('list.item_checked', id),
      addToList: (id) => emit('list.item_added', id),
    });
    await emit('list.item_added', APPLES);
    await emit('list.item_added', PEARS);
  });

  afterEach(() => {
    recent.destroy();
    vi.useRealTimers();
  });

  it('saves the check-off at once but keeps the row in place until the delay ends', async () => {
    await recent.check(row(APPLES));
    expect(events.at(-1)).toMatchObject({ type: 'list.item_checked', itemId: APPLES });
    vi.advanceTimersByTime(UNDO_MS - 1);
    expect(rows()).toEqual([
      [APPLES, true],
      [PEARS, false],
    ]);
    vi.advanceTimersByTime(1);
    expect(rows()).toEqual([[PEARS, false]]);
  });

  it('undoes a check-off and keeps the position', async () => {
    await recent.check(row(APPLES));
    vi.advanceTimersByTime(UNDO_MS - 1);
    await recent.undo(APPLES);
    vi.advanceTimersByTime(UNDO_MS * 2);
    expect(rows()).toEqual([
      [APPLES, false],
      [PEARS, false],
    ]);
  });

  it('keeps the row while the list state has not caught up with an undo', async () => {
    await recent.check(row(APPLES));
    const before = reduce(events, seedItems);
    await recent.undo(APPLES);
    const shown = groupedList(before, get(recent.held)).flatMap((g) => g.rows);
    expect(shown.map((r) => [r.itemId, r.checked])).toEqual([
      [APPLES, false],
      [PEARS, false],
    ]);
  });

  it('can check off again after an undo', async () => {
    await recent.check(row(APPLES));
    await recent.undo(APPLES);
    await recent.check(row(APPLES));
    expect(rows()[0]).toEqual([APPLES, true]);
    vi.advanceTimersByTime(UNDO_MS);
    expect(rows()).toEqual([[PEARS, false]]);
  });

  it('does not bring back an undone item that is later taken off elsewhere', async () => {
    await recent.check(row(APPLES));
    await recent.undo(APPLES);
    await emit('list.item_checked', APPLES);
    expect(rows()).toEqual([[PEARS, false]]);
  });

  it('hides a held row when the item is deleted', async () => {
    await recent.check(row(APPLES));
    await emit('item.deleted', APPLES);
    expect(rows()).toEqual([[PEARS, false]]);
  });

  it('leaves the item unchecked when saving fails', async () => {
    fail = true;
    await expect(recent.check(row(APPLES))).rejects.toThrow('Storage failure');
    expect(rows()[0]).toEqual([APPLES, false]);
    expect(get(recent.held).size).toBe(0);
  });
});
