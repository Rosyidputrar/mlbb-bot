import { config } from './config.mjs';

/**
 * Cache TTL + LRU sederhana berbasis Map (urutan iterasi Map = urutan insert).
 * Nilai: { data, storedAt } — data = hasil stalk() dari mlbb.mjs.
 */
export class TtlCache {
  #map = new Map();

  get size() {
    return this.#map.size;
  }

  get(key) {
    const entry = this.#map.get(key);
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
      this.#map.delete(key);
      return null;
    }
    this.#map.delete(key);
    this.#map.set(key, entry);
    return entry;
  }

  set(key, data) {
    this.#map.delete(key);
    this.#map.set(key, { data, storedAt: Date.now(), expiresAt: Date.now() + config.cacheTtlMs });
    while (this.#map.size > config.cacheMaxEntries) {
      const oldest = this.#map.keys().next().value;
      this.#map.delete(oldest);
    }
  }

  delete(key) {
    this.#map.delete(key);
  }

  clear() {
    this.#map.clear();
  }
}

export const cache = new TtlCache();
