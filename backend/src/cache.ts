/**
 * In-memory cache with a TTL per entry. Data is lost when the process restarts.
 * Concurrent calls for the same key share one in-flight request.
 * Failed loads are not cached.
 */
export class TtlCache<T> {
  private entries = new Map<string, { value: T; expiresAt: number }>();
  private inFlight = new Map<string, Promise<T>>();

  /** `ttlFor` lets a loader cache some results for less time, such as fallbacks. */
  async get(key: string, load: () => Promise<T>, ttlFor: (value: T) => number): Promise<T> {
    const entry = this.entries.get(key);
    if (entry && entry.expiresAt > Date.now()) return entry.value;

    const pending = this.inFlight.get(key);
    if (pending) return pending;

    const promise = load()
      .then((value) => {
        this.entries.set(key, { value, expiresAt: Date.now() + ttlFor(value) });
        return value;
      })
      .finally(() => this.inFlight.delete(key));
    this.inFlight.set(key, promise);
    return promise;
  }
}

export const MINUTE = 60 * 1000;
export const HOUR = 60 * MINUTE;
