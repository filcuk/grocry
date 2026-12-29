import Dexie, { type DexieOptions, type EntityTable } from 'dexie';
import type { GrocryEvent } from '@grocry/shared';

export interface MetaRow {
  key: 'clientId' | 'hlc' | 'lastSeq';
  value: string | number;
}

/** Local IndexedDB storage (GRCY-01). */
export class GrocryDB extends Dexie {
  /** Every event this client knows about, local and remote. */
  events!: EntityTable<GrocryEvent, 'id'>;
  /** Local events not yet acknowledged by the server. */
  outbox!: EntityTable<GrocryEvent, 'id'>;
  meta!: EntityTable<MetaRow, 'key'>;

  constructor(name = 'grocry', options?: DexieOptions) {
    super(name, options);
    this.version(1).stores({
      events: '&id, ts',
      outbox: '&id, ts',
      meta: '&key',
    });
  }

  async getMeta<T extends string | number>(key: MetaRow['key']): Promise<T | undefined> {
    return (await this.meta.get(key))?.value as T | undefined;
  }

  async setMeta(key: MetaRow['key'], value: string | number): Promise<void> {
    await this.meta.put({ key, value });
  }
}
