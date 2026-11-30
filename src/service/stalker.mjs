import { stalk, rankOf, MlbbError } from '../../mlbb.mjs';
import { queue, BusyError } from '../queue.mjs';
import { cache } from '../cache.mjs';
import { breaker } from '../breaker.mjs';
import { config } from '../config.mjs';

export const keyOf = (roleId, zoneId) => `${roleId}:${zoneId}`;

/** Parse input user: "123 456", "123 (456)", "123-456", "123,456". */
export const parseIds = (text) => {
  const match = String(text ?? '')
    .trim()
    .match(/^(\d{3,})\s*[\(\[\{\s,/\|:\-]+\s*(\d{2,})\s*[\)\]\}]?$/);
  if (!match) return null;
  const roleId = Number(match[1]);
  const zoneId = Number(match[2]);
  if (!Number.isSafeInteger(roleId) || !Number.isSafeInteger(zoneId)) return null;
  return { roleId, zoneId };
};

export class StalkBusyError extends BusyError {}
export class MoontonDownError extends Error {
  constructor(retryInMs) {
    super('moonton server unreachable');
    this.name = 'MoontonDownError';
    this.retryInMs = retryInMs;
  }
}

const withTimeout = (promise, ms) => {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new MlbbError('stalk timed out: game server did not respond')), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
};

/**
 * Ambil data player: cache → queue serial → mlbb.stalk().
 * onPosition dipanggil segera setelah job masuk antrean (sebelum selesai).
 * @returns {Promise<{ result: object, cached: boolean, storedAt?: number, position: number }>}
 */
export const fetchPlayer = async (roleId, zoneId, { force = false, onPosition } = {}) => {
  const key = keyOf(roleId, zoneId);

  if (!force) {
    const hit = cache.get(key);
    if (hit) return { result: hit.data, cached: true, storedAt: hit.storedAt, position: 0 };
  }

  if (!breaker.allow()) throw new MoontonDownError(breaker.retryInMs);

  const run = async () => {
    const result = await withTimeout(
      stalk({ roleId, zoneId }, { timeout: config.stalkTimeoutMs }),
      config.stalkTimeoutMs + 5000,
    );
    const failed = !result.profile && !result.stats;
    if (failed) {
      const message = result.errors?.profile ?? 'unknown error';
      breaker.recordFailure(new Error(message));
      throw new MlbbError(message);
    }
    breaker.recordSuccess();
    cache.set(key, result);
    return result;
  };

  const { promise, position } = await queue.push(key, run);
  if (typeof onPosition === 'function') onPosition(position);
  return { result: await promise, cached: false, position };
};

/** Umur entri cache dalam ms; Infinity jika tidak ada / sudah kedaluwarsa. */
export const cacheAge = (roleId, zoneId) => {
  const hit = cache.get(keyOf(roleId, zoneId));
  return hit ? Date.now() - hit.storedAt : Number.POSITIVE_INFINITY;
};

export { rankOf };
