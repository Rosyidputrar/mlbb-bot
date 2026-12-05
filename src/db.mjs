import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = join(dirname(fileURLToPath(import.meta.url)), '..', 'data');
mkdirSync(dir, { recursive: true });

export const db = new DatabaseSync(join(dir, 'bot.sqlite'));

db.exec(`
  PRAGMA journal_mode = WAL;

  CREATE TABLE IF NOT EXISTS watchlist (
    user_id    INTEGER NOT NULL,
    role_id    INTEGER NOT NULL,
    zone_id    INTEGER NOT NULL,
    label      TEXT,
    created_at INTEGER NOT NULL,
    PRIMARY KEY (user_id, role_id, zone_id)
  );

  CREATE TABLE IF NOT EXISTS snapshots (
    role_id      INTEGER NOT NULL,
    zone_id      INTEGER NOT NULL,
    rank_level   INTEGER,
    rank_name    TEXT,
    credit_score INTEGER,
    total_matches INTEGER,
    win_rate     REAL,
    taken_at     INTEGER NOT NULL,
    PRIMARY KEY (role_id, zone_id)
  );

  CREATE TABLE IF NOT EXISTS usage (
    day    TEXT NOT NULL,
    kind   TEXT NOT NULL,
    count  INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (day, kind)
  );

  CREATE TABLE IF NOT EXISTS blocked_users (
    user_id INTEGER PRIMARY KEY,
    at      INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS users (
    user_id     INTEGER PRIMARY KEY,
    first_name  TEXT,
    first_seen  INTEGER NOT NULL,
    last_seen   INTEGER NOT NULL,
    stalk_count INTEGER NOT NULL DEFAULT 0
  );
`);

const stmts = {
  watchAdd: db.prepare('INSERT OR REPLACE INTO watchlist (user_id, role_id, zone_id, label, created_at) VALUES (?, ?, ?, ?, ?)'),
  watchDel: db.prepare('DELETE FROM watchlist WHERE user_id = ? AND role_id = ? AND zone_id = ?'),
  watchList: db.prepare('SELECT role_id, zone_id, label FROM watchlist WHERE user_id = ? ORDER BY created_at'),
  watchAll: db.prepare('SELECT DISTINCT user_id, role_id, zone_id, label FROM watchlist'),
  watchCount: db.prepare('SELECT COUNT(*) AS n FROM watchlist WHERE user_id = ?'),
  snapshotGet: db.prepare('SELECT * FROM snapshots WHERE role_id = ? AND zone_id = ?'),
  snapshotSet: db.prepare(
    `INSERT INTO snapshots (role_id, zone_id, rank_level, rank_name, credit_score, total_matches, win_rate, taken_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(role_id, zone_id) DO UPDATE SET
       rank_level = excluded.rank_level, rank_name = excluded.rank_name,
       credit_score = excluded.credit_score, total_matches = excluded.total_matches,
       win_rate = excluded.win_rate, taken_at = excluded.taken_at`,
  ),
  usageBump: db.prepare(
    `INSERT INTO usage (day, kind, count) VALUES (?, ?, 1)
     ON CONFLICT(day, kind) DO UPDATE SET count = count + 1`,
  ),
  usageGet: db.prepare('SELECT day, kind, count FROM usage ORDER BY day DESC LIMIT ?'),
  blockUser: db.prepare('INSERT OR REPLACE INTO blocked_users (user_id, at) VALUES (?, ?)'),
  isBlocked: db.prepare('SELECT 1 FROM blocked_users WHERE user_id = ?'),
  unblockUser: db.prepare('DELETE FROM blocked_users WHERE user_id = ?'),
  blockedList: db.prepare('SELECT user_id, at FROM blocked_users ORDER BY at DESC'),
  unwatchAll: db.prepare('DELETE FROM watchlist WHERE user_id = ?'),
  userUpsert: db.prepare(
    `INSERT INTO users (user_id, first_name, first_seen, last_seen, stalk_count)
     VALUES (?, ?, ?, ?, 0)
     ON CONFLICT(user_id) DO UPDATE SET
       first_name = excluded.first_name,
       last_seen = excluded.last_seen`,
  ),
  userBumpStalk: db.prepare('UPDATE users SET stalk_count = stalk_count + 1 WHERE user_id = ?'),
  userGet: db.prepare('SELECT * FROM users WHERE user_id = ?'),
  userAll: db.prepare('SELECT * FROM users ORDER BY last_seen DESC'),
  userCount: db.prepare('SELECT COUNT(*) AS n FROM users'),
  userActiveCount: db.prepare('SELECT COUNT(*) AS n FROM users WHERE last_seen >= ?'),
  userTop: db.prepare('SELECT user_id, first_name, stalk_count FROM users ORDER BY stalk_count DESC LIMIT ?'),
};

export const MAX_WATCH_PER_USER = 10;

export const store = {
  watchAdd(userId, roleId, zoneId, label) {
    const { n } = stmts.watchCount.get(userId);
    if (n >= MAX_WATCH_PER_USER) return false;
    stmts.watchAdd.run(userId, roleId, zoneId, label ?? null, Date.now());
    return true;
  },
  watchDel: (userId, roleId, zoneId) => stmts.watchDel.run(userId, roleId, zoneId).changes > 0,
  watchList: (userId) => stmts.watchList.all(userId),
  watchAll: () => stmts.watchAll.all(),
  watchCount: (userId) => stmts.watchCount.get(userId).n,
  snapshotGet: (roleId, zoneId) => stmts.snapshotGet.get(roleId, zoneId) ?? null,
  snapshotSet: (roleId, zoneId, data) =>
    stmts.snapshotSet.run(
      roleId,
      zoneId,
      data.rankLevel ?? 0,
      data.rankName ?? null,
      data.creditScore ?? 0,
      data.totalMatches ?? 0,
      data.winRate ?? 0,
      Date.now(),
    ),
  usageBump: (kind) => {
    const day = new Date().toISOString().slice(0, 10);
    stmts.usageBump.run(day, kind);
  },
  usageRecent: (limit = 30) => stmts.usageGet.all(limit),
  blockUser: (userId) => stmts.blockUser.run(userId, Date.now()),
  isBlocked: (userId) => Boolean(stmts.isBlocked.get(userId)),
  unblockUser: (userId) => stmts.unblockUser.run(userId).changes > 0,
  blockedList: () => stmts.blockedList.all(),
  unwatchAll: (userId) => stmts.unwatchAll.run(userId).changes,
  /** Catat update dari user (dipanggil middleware logger). */
  userTouch: (userId, firstName) => {
    if (!Number.isSafeInteger(userId) || userId <= 0) return;
    const now = Date.now();
    stmts.userUpsert.run(userId, String(firstName ?? '?').slice(0, 64), now, now);
  },
  userBumpStalk: (userId) => {
    if (!Number.isSafeInteger(userId) || userId <= 0) return;
    stmts.userBumpStalk.run(userId);
  },
  userGet: (userId) => stmts.userGet.get(userId) ?? null,
  userAll: () => stmts.userAll.all(),
  userCount: () => stmts.userCount.get().n,
  userActiveCount: (sinceMs) => stmts.userActiveCount.get(sinceMs).n,
  userTop: (limit = 10) => stmts.userTop.all(limit),
};
