import 'dotenv/config';

const required = (name) => {
  const value = String(process.env[name] ?? '').trim();
  if (!value) {
    console.error(`[config] ${name} wajib diisi di .env (lihat .env.example)`);
    process.exit(1);
  }
  return value;
};

const optionalInt = (name, fallback) => {
  const value = Number(process.env[name]);
  return Number.isSafeInteger(value) && value > 0 ? value : fallback;
};

export const config = {
  botToken: required('BOT_TOKEN'),
  adminId: Number(process.env.ADMIN_ID) || 0,
  accessMode: process.env.ACCESS_MODE === 'private' ? 'private' : 'public',
  cacheTtlMs: optionalInt('CACHE_TTL_MS', 5 * 60 * 1000),
  cacheMaxEntries: 500,
  queueMaxPending: optionalInt('QUEUE_MAX_PENDING', 8),
  queueMinGapMs: optionalInt('QUEUE_MIN_GAP_MS', 2500),
  stalkTimeoutMs: optionalInt('STALK_TIMEOUT_MS', 15000),
  breakerFailThreshold: 3,
  breakerOpenMs: 5 * 60 * 1000,
  refreshCooldownMs: 60 * 1000,
};
