import { config } from './config.mjs';

export class BusyError extends Error {
  constructor(position) {
    super('queue is full');
    this.name = 'BusyError';
    this.position = position;
  }
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Antrian serial global — HANYA 1 job aktif pada satu waktu.
 * Wajib: guest session Moonton saling membatalkan jika paralel.
 * Job dengan key sama yang sudah menunggu digabung (deduplikasi).
 */
export class SerialQueue {
  #pending = new Map();
  #running = false;
  #chain = Promise.resolve();

  get pendingCount() {
    return this.#pending.size;
  }

  get isRunning() {
    return this.#running;
  }

  /**
   * @param {string} key  mis. "691438098:8747"
   * @param {() => Promise<any>} task
   * @returns {Promise<{ promise: Promise<any>, position: number }>}
   */
  push(key, task) {
    const existing = this.#pending.get(key);
    if (existing) return Promise.resolve({ promise: existing.promise, position: existing.position, deduped: true });

    const position = this.#pending.size + (this.#running ? 1 : 0);
    if (this.#pending.size >= config.queueMaxPending) return Promise.reject(new BusyError(position));

    let resolve;
    let reject;
    const promise = new Promise((res, rej) => {
      resolve = res;
      reject = rej;
    });
    this.#pending.set(key, { promise, position, task, resolve, reject });

    this.#chain = this.#chain.then(() => this.#drain());
    return Promise.resolve({ promise, position, deduped: false });
  }

  async #drain() {
    if (this.#running) return;
    const entry = this.#firstEntry();
    if (!entry) return;
    const [key, job] = entry;
    this.#pending.delete(key);
    this.#running = true;
    try {
      job.resolve(await job.task());
    } catch (error) {
      job.reject(error);
    } finally {
      this.#running = false;
      await sleep(config.queueMinGapMs);
      this.#chain = this.#chain.then(() => this.#drain());
    }
  }

  #firstEntry() {
    for (const entry of this.#pending) return entry;
    return null;
  }
}

export const queue = new SerialQueue();
