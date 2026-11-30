import { store } from './db.mjs';

/** Statistik pemakaian bot (in-memory + persist per hari ke SQLite). */
export const stats = {
  startedAt: Date.now(),
  counters: {
    stalkRequests: 0,
    cacheHits: 0,
    cacheMisses: 0,
    moontonErrors: 0,
    busyRejections: 0,
    refreshRequests: 0,
    inlineQueries: 0,
    compareRequests: 0,
    watchNotifications: 0,
  },

  bump(kind, persist = false) {
    if (this.counters[kind] !== undefined) this.counters[kind] += 1;
    if (persist) store.usageBump(kind);
  },

  uptimeSeconds() {
    return Math.round((Date.now() - this.startedAt) / 1000);
  },

  summary() {
    const c = this.counters;
    const total = c.stalkRequests + c.compareRequests * 2;
    const hitRate = total > 0 ? ((c.cacheHits / Math.max(1, c.cacheHits + c.cacheMisses)) * 100).toFixed(1) : '0';
    return { ...c, totalQueries: total, cacheHitRate: hitRate, uptimeSeconds: this.uptimeSeconds() };
  },
};
