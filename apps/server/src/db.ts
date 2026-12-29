import Database from 'better-sqlite3';
import { randomUUID } from 'node:crypto';
import type { GrocryEvent, Share, StoredEvent } from '@grocry/shared';

export interface InsertResult {
  /** The newly stored events; those already present are left out. */
  stored: StoredEvent[];
  /** Ids of new events that didn't fit. */
  full: string[];
}

export interface EventLog {
  /** Store events, ignoring ids already present. */
  insert(events: readonly GrocryEvent[]): InsertResult;
  /** Events with `seq > since`, in seq order. */
  since(since: number, limit: number): StoredEvent[];
}

/** Temporary lists. Each has its own event log, apart from the main one. */
export interface ShareStore {
  create(expiresAt: number): Share;
  /** Undefined once expired, even if not deleted yet. */
  get(id: string): Share | undefined;
  /** Shares that haven't expired, newest first. */
  list(): Share[];
  /** Deletes the share and its events for good. */
  delete(id: string): void;
  purgeExpired(): void;
  log(id: string, maxEvents: number): EventLog;
}

export interface EventStore extends EventLog {
  readonly shares: ShareStore;
  lastSeq(): number;
  close(): void;
}

export function openEventStore(filename: string): EventStore {
  const db = new Database(filename);
  db.pragma('journal_mode = WAL');
  db.pragma('synchronous = NORMAL');
  db.pragma('foreign_keys = ON');
  // Overwrite deleted shares instead of only unlinking them.
  db.pragma('secure_delete = ON');
  db.exec(`
    CREATE TABLE IF NOT EXISTS events (
      seq         INTEGER PRIMARY KEY AUTOINCREMENT,
      id          TEXT    NOT NULL UNIQUE,
      list_id     TEXT    NOT NULL,
      ts          TEXT    NOT NULL,
      json        TEXT    NOT NULL,
      received_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS shares (
      id         TEXT    PRIMARY KEY,
      created_at INTEGER NOT NULL,
      expires_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS share_events (
      share_id TEXT    NOT NULL REFERENCES shares (id) ON DELETE CASCADE,
      seq      INTEGER NOT NULL,
      id       TEXT    NOT NULL,
      json     TEXT    NOT NULL,
      PRIMARY KEY (share_id, seq),
      UNIQUE (share_id, id)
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
    return { stored, full: [] };
  });

  return {
    shares: openShareStore(db),
    insert: (events) => insertMany(events),
    since: (since, limit) =>
      sinceStmt
        .all(since, limit)
        .map((row) => ({ seq: row.seq, event: JSON.parse(row.json) as GrocryEvent })),
    lastSeq: () => lastSeqStmt.get()?.seq ?? 0,
    close: () => db.close(),
  };
}

interface ShareRow {
  id: string;
  created_at: number;
  expires_at: number;
}

function openShareStore(db: Database.Database): ShareStore {
  const createStmt = db.prepare(`INSERT INTO shares (id, created_at, expires_at) VALUES (?, ?, ?)`);
  const getStmt = db.prepare<[string, number], ShareRow>(
    `SELECT * FROM shares WHERE id = ? AND expires_at > ?`,
  );
  const listStmt = db.prepare<[number], ShareRow>(
    `SELECT * FROM shares WHERE expires_at > ? ORDER BY created_at DESC, rowid DESC`,
  );
  const deleteStmt = db.prepare(`DELETE FROM shares WHERE id = ?`);
  const purgeStmt = db.prepare(`DELETE FROM shares WHERE expires_at <= ?`);
  const lastSeqStmt = db.prepare<[string], { seq: number | null }>(
    `SELECT MAX(seq) AS seq FROM share_events WHERE share_id = ?`,
  );
  const hasStmt = db.prepare(`SELECT 1 FROM share_events WHERE share_id = ? AND id = ?`);
  const insertStmt = db.prepare(
    `INSERT INTO share_events (share_id, seq, id, json) VALUES (?, ?, ?, ?)`,
  );
  const sinceStmt = db.prepare<[string, number, number], { seq: number; json: string }>(
    `SELECT seq, json FROM share_events WHERE share_id = ? AND seq > ? ORDER BY seq LIMIT ?`,
  );

  const toShare = (row: ShareRow): Share => ({
    id: row.id,
    createdAt: new Date(row.created_at).toISOString(),
    expiresAt: new Date(row.expires_at).toISOString(),
  });

  // Seqs count from 1 without gaps in every share, as the sync client expects.
  const insertMany = db.transaction(
    (shareId: string, events: readonly GrocryEvent[], maxEvents: number): InsertResult => {
      const result: InsertResult = { stored: [], full: [] };
      let seq = lastSeqStmt.get(shareId)?.seq ?? 0;
      for (const event of events) {
        if (hasStmt.get(shareId, event.id)) continue;
        if (seq >= maxEvents) {
          result.full.push(event.id);
          continue;
        }
        insertStmt.run(shareId, ++seq, event.id, JSON.stringify(event));
        result.stored.push({ seq, event });
      }
      return result;
    },
  );

  // Deleted rows would otherwise linger in the write-ahead log.
  const truncateWal = () => db.pragma('wal_checkpoint(TRUNCATE)');

  return {
    create(expiresAt) {
      const row = { id: randomUUID(), created_at: Date.now(), expires_at: expiresAt };
      createStmt.run(row.id, row.created_at, row.expires_at);
      return toShare(row);
    },
    get(id) {
      const row = getStmt.get(id, Date.now());
      return row && toShare(row);
    },
    list: () => listStmt.all(Date.now()).map(toShare),
    delete(id) {
      if (deleteStmt.run(id).changes > 0) truncateWal();
    },
    purgeExpired() {
      if (purgeStmt.run(Date.now()).changes > 0) truncateWal();
    },
    log: (id, maxEvents) => ({
      insert: (events) => insertMany(id, events, maxEvents),
      since: (since, limit) =>
        sinceStmt
          .all(id, since, limit)
          .map((row) => ({ seq: row.seq, event: JSON.parse(row.json) as GrocryEvent })),
    }),
  };
}
