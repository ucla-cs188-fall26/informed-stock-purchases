import { db } from './db.js';

/**
 * Cache with a TTL per entry, stored in the demo JSON database (`db.ts`), so it survives restarts.
 * Concurrent calls for the same key share one in-flight request. Failed loads are not cached.
 */
export class TtlCache<T> {
  private inFlight = new Map<string, Promise<T>>();

  /** `table` names this cache in the database. */
  constructor(private readonly table: string) {}

  /** `ttlFor` lets a loader cache some results for less time, such as fallbacks. */
  async get(key: string, load: () => Promise<T>, ttlFor: (value: T) => number): Promise<T> {
    const cached = db.get<T>(this.table, key);
    if (cached !== undefined) return cached;

    const pending = this.inFlight.get(key);
    if (pending) return pending;

    const promise = load()
      .then((value) => {
        db.set(this.table, key, value, ttlFor(value));
        return value;
      })
      .finally(() => this.inFlight.delete(key));
    this.inFlight.set(key, promise);
    return promise;
  }
}

export const MINUTE = 60 * 1000;
export const HOUR = 60 * MINUTE;
