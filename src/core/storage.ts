/* ═══════════════════════════════════════════════════════════════════════════
   [THÀNH VIÊN 1 · CHUỖI KHỐI]  storage.ts — Lưu chuỗi khối xuống đĩa (SQLite)
   ───────────────────────────────────────────────────────────────────────────
   • File này làm gì?  Ghi block, ảnh chụp sổ cái và chỉ mục giao dịch vào một
                       file SQLite. Tắt cả mạng rồi bật lại vẫn còn nguyên dữ liệu.
   • Ai gọi file này?  core/blockchain.ts, main.ts (mở file), tests, demo.ts
   • File này gọi ai?  node:sqlite (có sẵn trong Node.js ≥ 22, không cần cài thêm)

   💡 BẢNG DỮ LIỆU
      blocks(height, hash, data)            — toàn bộ block dạng JSON
      state(height, data)                   — ảnh chụp sổ cái sau block mới nhất
      txs(hash, height, idx, type)          — tra giao dịch theo hash trong O(log n)
      tx_parties(address, height, idx, hash)— lịch sử giao dịch của từng tài khoản
      meta(key, value)                      — genesis hash, phiên bản…
   💡 NGUYÊN TỬ: block + sổ cái + chỉ mục được ghi trong MỘT transaction SQLite
      (BEGIN … COMMIT). Mất điện giữa chừng ⇒ hoặc có đủ cả ba, hoặc không có gì,
      không bao giờ có chuyện block đã ghi mà sổ cái chưa cập nhật.
   ═══════════════════════════════════════════════════════════════════════════ */
import { DatabaseSync } from 'node:sqlite';
import type { Block } from '../types.js';
import type { StateSnapshot } from '../ledger/state.js';

export interface TxIndexEntry {
  hash: string;
  height: number;
  index: number;
  type: string;
  parties: string[];
}

export interface TxLocation {
  hash: string;
  height: number;
  index: number;
}

export interface StoredState {
  height: number;
  snapshot: StateSnapshot;
}

/** Giao diện chung — SQLite khi chạy thật, bộ nhớ khi kiểm thử/demo */
export interface BlockStore {
  readonly kind: 'sqlite' | 'memory';
  /** Chiều cao block cao nhất đã lưu, -1 nếu chưa có gì */
  latestHeight(): number;
  getBlock(height: number): Block | undefined;
  getBlocks(from: number, limit: number): Block[];
  /** Ghi NGUYÊN TỬ: block + ảnh chụp sổ cái + chỉ mục giao dịch */
  saveBlock(block: Block, state: StoredState, txIndex: TxIndexEntry[]): void;
  loadState(): StoredState | undefined;
  getMeta(key: string): string | undefined;
  setMeta(key: string, value: string): void;
  findTx(hash: string): TxLocation | undefined;
  txsByAddress(address: string, limit: number, beforeHeight?: number): TxLocation[];
  recentTxs(limit: number): TxLocation[];
  /** ⚠ CHỈ CHO DEMO: ghi đè một block đã lưu (đóng vai kẻ sửa trộm file dữ liệu) */
  overwriteBlockForDemo(block: Block): void;
  close(): void;
}

/* ═══════════════════════════════════════════════════════════════════════════
   1. SQLite — dùng khi chạy thật
   ═══════════════════════════════════════════════════════════════════════════ */
export class SqliteBlockStore implements BlockStore {
  readonly kind = 'sqlite' as const;
  private db: DatabaseSync;

  constructor(path: string) {
    this.db = new DatabaseSync(path);
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA synchronous = FULL;
      CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS blocks (height INTEGER PRIMARY KEY, hash TEXT NOT NULL UNIQUE, data TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS txs (hash TEXT PRIMARY KEY, height INTEGER NOT NULL, idx INTEGER NOT NULL, type TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS tx_parties (
        address TEXT NOT NULL, height INTEGER NOT NULL, idx INTEGER NOT NULL, hash TEXT NOT NULL,
        PRIMARY KEY (address, height, idx)
      );
      CREATE TABLE IF NOT EXISTS state (id INTEGER PRIMARY KEY CHECK (id = 1), height INTEGER NOT NULL, data TEXT NOT NULL);
    `);
  }

  latestHeight(): number {
    const row = this.db.prepare('SELECT MAX(height) AS h FROM blocks').get() as { h: number | null };
    return row.h ?? -1;
  }

  getBlock(height: number): Block | undefined {
    const row = this.db.prepare('SELECT data FROM blocks WHERE height = ?').get(height) as { data: string } | undefined;
    return row ? (JSON.parse(row.data) as Block) : undefined;
  }

  getBlocks(from: number, limit: number): Block[] {
    const rows = this.db.prepare('SELECT data FROM blocks WHERE height >= ? ORDER BY height LIMIT ?').all(from, limit) as { data: string }[];
    return rows.map((r) => JSON.parse(r.data) as Block);
  }

  saveBlock(block: Block, state: StoredState, txIndex: TxIndexEntry[]): void {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      this.db.prepare('INSERT INTO blocks (height, hash, data) VALUES (?, ?, ?)').run(block.header.height, block.hash, JSON.stringify(block));
      const insTx = this.db.prepare('INSERT INTO txs (hash, height, idx, type) VALUES (?, ?, ?, ?)');
      const insParty = this.db.prepare('INSERT OR IGNORE INTO tx_parties (address, height, idx, hash) VALUES (?, ?, ?, ?)');
      for (const t of txIndex) {
        insTx.run(t.hash, t.height, t.index, t.type);
        for (const a of t.parties) insParty.run(a, t.height, t.index, t.hash);
      }
      this.db
        .prepare('INSERT INTO state (id, height, data) VALUES (1, ?, ?) ON CONFLICT(id) DO UPDATE SET height = excluded.height, data = excluded.data')
        .run(state.height, JSON.stringify(state.snapshot));
      this.db.exec('COMMIT');
    } catch (e) {
      this.db.exec('ROLLBACK');
      throw e;
    }
  }

  loadState(): StoredState | undefined {
    const row = this.db.prepare('SELECT height, data FROM state WHERE id = 1').get() as { height: number; data: string } | undefined;
    return row ? { height: row.height, snapshot: JSON.parse(row.data) as StateSnapshot } : undefined;
  }

  getMeta(key: string): string | undefined {
    const row = this.db.prepare('SELECT value FROM meta WHERE key = ?').get(key) as { value: string } | undefined;
    return row?.value;
  }

  setMeta(key: string, value: string): void {
    this.db.prepare('INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(key, value);
  }

  findTx(hash: string): TxLocation | undefined {
    const row = this.db.prepare('SELECT hash, height, idx FROM txs WHERE hash = ?').get(hash) as { hash: string; height: number; idx: number } | undefined;
    return row ? { hash: row.hash, height: row.height, index: row.idx } : undefined;
  }

  txsByAddress(address: string, limit: number, beforeHeight = Number.MAX_SAFE_INTEGER): TxLocation[] {
    const rows = this.db
      .prepare('SELECT hash, height, idx FROM tx_parties WHERE address = ? AND height < ? ORDER BY height DESC, idx DESC LIMIT ?')
      .all(address, beforeHeight, limit) as { hash: string; height: number; idx: number }[];
    return rows.map((r) => ({ hash: r.hash, height: r.height, index: r.idx }));
  }

  recentTxs(limit: number): TxLocation[] {
    const rows = this.db.prepare('SELECT hash, height, idx FROM txs ORDER BY height DESC, idx DESC LIMIT ?').all(limit) as {
      hash: string;
      height: number;
      idx: number;
    }[];
    return rows.map((r) => ({ hash: r.hash, height: r.height, index: r.idx }));
  }

  overwriteBlockForDemo(block: Block): void {
    this.db.prepare('UPDATE blocks SET data = ? WHERE height = ?').run(JSON.stringify(block), block.header.height);
  }

  close(): void {
    this.db.close();
  }
}

/* ═══════════════════════════════════════════════════════════════════════════
   2. Bộ nhớ — dùng cho kiểm thử và demo (cùng giao diện, không ghi đĩa)
   ═══════════════════════════════════════════════════════════════════════════ */
export class MemoryBlockStore implements BlockStore {
  readonly kind = 'memory' as const;
  private blocks: string[] = []; // lưu JSON để mô phỏng đúng việc đọc/ghi đĩa (không chia sẻ tham chiếu)
  private state?: string;
  private stateHeight = -1;
  private meta = new Map<string, string>();
  private txIndex = new Map<string, TxLocation>();
  private parties = new Map<string, TxLocation[]>();
  private order: TxLocation[] = [];

  latestHeight(): number {
    return this.blocks.length - 1;
  }
  getBlock(height: number): Block | undefined {
    const s = this.blocks[height];
    return s ? (JSON.parse(s) as Block) : undefined;
  }
  getBlocks(from: number, limit: number): Block[] {
    return this.blocks.slice(Math.max(0, from), Math.max(0, from) + limit).map((s) => JSON.parse(s) as Block);
  }
  saveBlock(block: Block, state: StoredState, txIndex: TxIndexEntry[]): void {
    if (block.header.height !== this.blocks.length) throw new Error(`Lưu sai thứ tự: cần block #${this.blocks.length}`);
    this.blocks.push(JSON.stringify(block));
    for (const t of txIndex) {
      const loc = { hash: t.hash, height: t.height, index: t.index };
      this.txIndex.set(t.hash, loc);
      this.order.push(loc);
      for (const a of t.parties) this.parties.set(a, [...(this.parties.get(a) ?? []), loc]);
    }
    this.state = JSON.stringify(state.snapshot);
    this.stateHeight = state.height;
  }
  loadState(): StoredState | undefined {
    return this.state ? { height: this.stateHeight, snapshot: JSON.parse(this.state) as StateSnapshot } : undefined;
  }
  getMeta(key: string): string | undefined {
    return this.meta.get(key);
  }
  setMeta(key: string, value: string): void {
    this.meta.set(key, value);
  }
  findTx(hash: string): TxLocation | undefined {
    return this.txIndex.get(hash);
  }
  txsByAddress(address: string, limit: number, beforeHeight = Number.MAX_SAFE_INTEGER): TxLocation[] {
    return (this.parties.get(address) ?? []).filter((l) => l.height < beforeHeight).reverse().slice(0, limit);
  }
  recentTxs(limit: number): TxLocation[] {
    return [...this.order].reverse().slice(0, limit);
  }
  overwriteBlockForDemo(block: Block): void {
    this.blocks[block.header.height] = JSON.stringify(block);
  }
  close(): void {
    /* không có gì để đóng */
  }
}
