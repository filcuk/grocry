import Database from 'better-sqlite3';
import type { GrocryEvent, StoredEvent } from '@grocry/shared';

export interface EventStore {
  /** Store events, ignoring ids already present. Returns the newly stored ones. */
  insert(events: readonly GrocryEvent[]): StoredEvent[];
  /** Events with `seq > since`, in seq order. */
  since(since: number, limit: number): StoredEvent[];
  lastSeq(): number;
  close(): void;
}

export function openEventStore(filename: string): EventStore {
  const db = new Database(filename);
  db.pragma('journal_mode = WAL');
  db.pragma('synchronous = NORMAL');
  db.exec(`
    CREATE TABLE IF NOT EXISTS events (
      seq         INTEGER PRIMARY KEY AUTOINCREMENT,
      id          TEXT    NOT NULL UNIQUE,
      list_id     TEXT    NOT NULL,
      ts          TEXT    NOT NULL,
      json        TEXT    NOT NULL,
      received_at INTEGER NOT NULL
    );
  `);

  const insertStmt = db.prepare(
    `INSERT OR IGNORE INTO events (id, list_id, ts, json, received_at) VALUES (?, ?, ?, ?, ?)`,
  );
  const sinceStmt = db.prepare<[number, number], { seq: number; json: string }>(
    `SELECT seq, json FROM events WHERE seq > ? ORDER BY seq LIMIT ?`,
  );
  const lastSeqStmt = db.prepare<[], { seq: number | null }>(`SELECT MAX(seq) AS seq FROM events`);

  const insertMany = db.transaction((events: readonly GrocryEvent[]) => {
    const stored: StoredEvent[] = [];
    const now = Date.now();
    for (const event of events) {
      const result = insertStmt.run(event.id, event.listId, event.ts, JSON.stringify(event), now);
      if (result.changes > 0) stored.push({ seq: Number(result.lastInsertRowid), event });
    }
    return stored;
  });

  return {
    insert: (events) => insertMany(events),
    since: (since, limit) =>
      sinceStmt
        .all(since, limit)
        .map((row) => ({ seq: row.seq, event: JSON.parse(row.json) as GrocryEvent })),
    lastSeq: () => lastSeqStmt.get()?.seq ?? 0,
    close: () => db.close(),
  };
}
