import { get, writable, type Readable } from 'svelte/store';
import type { Actions } from './data/actions.js';
import type { ListRow } from './view.js';

/** How long a checked-off row stays on screen so it can be undone. */
export const UNDO_MS = 5000;

export interface HeldRow {
  /** The row as it was when checked off; its `addedAt` keeps the position. */
  row: ListRow;
  /** False once undone: the row then only keeps its position. */
  checked: boolean;
  /** HLC timestamp of the undo. The list state only includes it a moment later. */
  undoneAt?: string;
}

/**
 * Keeps rows visible for a while after check-off (GRCY-30). The check-off event
 * is saved at once, so nothing is lost if the app closes; only this screen
 * delays hiding the row. Undo puts the item back with a normal add event.
 */
export class RecentChecks {
  private readonly store = writable<ReadonlyMap<string, HeldRow>>(new Map());
  private readonly timers = new Map<string, ReturnType<typeof setTimeout>>();
  private readonly actions: Pick<Actions, 'checkOff' | 'addToList'>;
  readonly held: Readable<ReadonlyMap<string, HeldRow>> = { subscribe: this.store.subscribe };

  constructor(actions: Pick<Actions, 'checkOff' | 'addToList'>) {
    this.actions = actions;
  }

  async check(row: ListRow): Promise<void> {
    const { itemId } = row;
    // Checked again after an undo: keep the position from the first time.
    const original = get(this.store).get(itemId)?.row ?? row;
    this.set(itemId, { row: original, checked: true });
    this.startTimer(itemId);
    try {
      await this.actions.checkOff(itemId);
    } catch (err) {
      this.release(itemId);
      throw err;
    }
  }

  async undo(itemId: string): Promise<void> {
    this.stopTimer(itemId);
    let undoneAt: string;
    try {
      undoneAt = (await this.actions.addToList(itemId)).ts;
    } catch (err) {
      this.startTimer(itemId);
      throw err;
    }
    const held = get(this.store).get(itemId);
    if (held) this.set(itemId, { row: held.row, checked: false, undoneAt });
  }

  destroy(): void {
    for (const itemId of [...this.timers.keys()]) this.stopTimer(itemId);
  }

  private startTimer(itemId: string): void {
    this.stopTimer(itemId);
    this.timers.set(
      itemId,
      setTimeout(() => this.release(itemId), UNDO_MS),
    );
  }

  private stopTimer(itemId: string): void {
    clearTimeout(this.timers.get(itemId));
    this.timers.delete(itemId);
  }

  private release(itemId: string): void {
    this.stopTimer(itemId);
    this.store.update((map) => {
      const next = new Map(map);
      next.delete(itemId);
      return next;
    });
  }

  private set(itemId: string, held: HeldRow): void {
    this.store.update((map) => new Map(map).set(itemId, held));
  }
}
