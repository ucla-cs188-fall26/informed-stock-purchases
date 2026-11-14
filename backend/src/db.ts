import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * DEMO ONLY: a tiny key-value store kept in one JSON file, so cached data survives backend restarts.
 * It rewrites the whole file on every change and assumes a single process. Replace it with a real
 * database before anything beyond local demos.
 */
const DB_PATH = process.env.DB_PATH || fileURLToPath(new URL('../.data/db.json', import.meta.url));

interface Row {
  value: unknown;
  /** Unix time in ms. */
  expiresAt: number;
}
type Data = Record<string, Record<string, Row>>;

function removeExpired(data: Data) {
  const now = Date.now();
  for (const table of Object.values(data)) {
    for (const [key, row] of Object.entries(table)) if (row.expiresAt <= now) delete table[key];
  }
}

function load(): Data {
  try {
    const data = JSON.parse(readFileSync(DB_PATH, 'utf8')) as Data;
    removeExpired(data);
    return data;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') console.warn('[db] Starting empty:', error);
    return {};
  }
}

const data = load();

function save() {
  removeExpired(data);
  mkdirSync(path.dirname(DB_PATH), { recursive: true });
  // Write to a temp file first so a crash mid-write can't leave broken JSON behind.
  const tmp = `${DB_PATH}.tmp`;
  writeFileSync(tmp, JSON.stringify(data, null, 2));
  renameSync(tmp, DB_PATH);
}

export const db = {
  get<T>(table: string, key: string): T | undefined {
    const row = data[table]?.[key];
    return row && row.expiresAt > Date.now() ? (row.value as T) : undefined;
  },
  set(table: string, key: string, value: unknown, ttlMs: number) {
    (data[table] ??= {})[key] = { value, expiresAt: Date.now() + ttlMs };
    try {
      save();
    } catch (error) {
      console.error('[db] Failed to save:', error); // keep serving from memory
    }
  },
};
