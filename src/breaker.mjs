import { config } from './config.mjs';

const CONNECTIVITY_PATTERNS = [
  'did not return an account',
  'did not return a zone address',
  'server did not respond',
  'did not answer opcode',
  'connection closed',
  'ETIMEDOUT',
  'ECONNREFUSED',
  'ECONNRESET',
  'EHOSTUNREACH',
  'ENOTFOUND',
];

const isConnectivityError = (error) => {
  const message = String(error?.message ?? '');
  return CONNECTIVITY_PATTERNS.some((pattern) => message.includes(pattern));
};

/**
 * Circuit breaker ke server Moonton.
 * closed  -> normal
 * open    -> semua permintaan langsung ditolak (5 menit), tanpa buka sesi guest
 * half-open -> 1 percobaan tes diizinkan
 */
export class CircuitBreaker {
  #state = 'closed';
  #failures = 0;
  #openedAt = 0;

  get state() {
    if (this.#state === 'open' && Date.now() - this.#openedAt >= config.breakerOpenMs) {
      this.#state = 'half-open';
    }
    return this.#state;
  }

  get retryInMs() {
    if (this.#state !== 'open') return 0;
    return Math.max(0, config.breakerOpenMs - (Date.now() - this.#openedAt));
  }

  allow() {
    const state = this.state;
    return state === 'closed' || state === 'half-open';
  }

  recordSuccess() {
    this.#failures = 0;
    this.#state = 'closed';
  }

  recordFailure(error) {
    if (!isConnectivityError(error)) return;
    if (this.#state === 'half-open') {
      this.#trip();
      return;
    }
    this.#failures += 1;
    if (this.#failures >= config.breakerFailThreshold) this.#trip();
  }

  #trip() {
    this.#state = 'open';
    this.#openedAt = Date.now();
    this.#failures = 0;
  }
}

export const breaker = new CircuitBreaker();
