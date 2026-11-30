import { store } from '../db.mjs';
import { fetchPlayer } from '../service/stalker.mjs';
import { stats } from '../stats.mjs';
import { esc, relativeTime } from '../ui/format.mjs';
import { breaker } from '../breaker.mjs';

const CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000; // 6 jam
const MIN_AGE_MS = 60 * 60 * 1000; // snapshot minimal 1 jam sebelum dicek lagi

let timer = null;
let running = false;

const snapshotOf = (result) => ({
  rankLevel: result.profile?.rankLevel ?? 0,
  rankName: result.profile?.rank?.fullName ?? 'Unranked',
  creditScore: result.profile?.creditScore ?? 0,
  totalMatches: result.stats?.totalMatches ?? 0,
  winRate: result.stats?.winRate ?? 0,
});

const diffText = (prev, curr) => {
  const lines = [];
  if (prev.rankName && prev.rankName !== curr.rankName) {
    lines.push(`🏅 Rank: ${esc(prev.rankName)} → <b>${esc(curr.rankName)}</b>`);
  } else if (curr.rankLevel && prev.rankLevel !== curr.rankLevel) {
    const delta = curr.rankLevel - prev.rankLevel;
    lines.push(`🏅 Poin rank: ${prev.rankLevel} → <b>${curr.rankLevel}</b> (${delta > 0 ? '+' : ''}${delta})`);
  }
  if (prev.creditScore && curr.creditScore && prev.creditScore !== curr.creditScore) {
    const delta = curr.creditScore - prev.creditScore;
    lines.push(`💯 Credit score: ${prev.creditScore} → <b>${curr.creditScore}</b> (${delta > 0 ? '+' : ''}${delta})`);
  }
  if (curr.totalMatches > prev.totalMatches) {
    lines.push(`⚔️ Match baru: +${curr.totalMatches - prev.totalMatches} (WR ${String(curr.winRate).replace('.', ',')}%)`);
  }
  return lines;
};

/** Satu putaran: cek semua watchlist, bandingkan snapshot, kirim notifikasi. */
export const runWatchCycle = async (bot) => {
  if (running) return;
  running = true;
  const t0 = Date.now();
  let checked = 0;
  let notified = 0;
  try {
    if (breaker.state === 'open') return;

    const entries = store.watchAll();
    for (const entry of entries) {
      // jeda antar target sudah diatur queue (MIN_GAP), tapi beri napas tambahan
      if (breaker.state === 'open') break;
      const prev = store.snapshotGet(entry.role_id, entry.zone_id);
      if (prev && Date.now() - prev.taken_at < MIN_AGE_MS) continue;

      try {
        const { result } = await fetchPlayer(entry.role_id, entry.zone_id);
        const curr = snapshotOf(result);
        checked += 1;

        if (prev) {
          const lines = diffText(prev, curr);
          if (lines.length) {
            const label = entry.label ? ` (${esc(entry.label)})` : '';
            await bot.api
              .sendMessage(
                entry.user_id,
                `🔔 <b>Perubahan terdeteksi!</b>\n` +
                  `👤 ${esc(result.profile?.name ?? '?')}${label} — <code>${entry.role_id} (${entry.zone_id})</code>\n\n` +
                  `${lines.join('\n')}\n\n<i>cek ${relativeTime(Math.floor(Date.now() / 1000))}</i>`,
                { parse_mode: 'HTML', link_preview_options: { is_disabled: true } },
              )
              .catch(() => {});
            notified += 1;
            stats.bump('watchNotifications');
          }
        }
        store.snapshotSet(entry.role_id, entry.zone_id, curr);
      } catch (error) {
        console.error(`[watch] ${entry.role_id} (${entry.zone_id}) gagal: ${error.message}`);
        if (breaker.state === 'open') break;
      }
    }
  } finally {
    running = false;
    console.log(`[watch] siklus selesai: ${checked} dicek, ${notified} notifikasi (${((Date.now() - t0) / 1000).toFixed(0)}s)`);
  }
};

/** Mulai scheduler watchlist. */
export const startWatcher = (bot) => {
  if (timer) return;
  // siklus pertama 2 menit setelah boot (biarkan bot stabil dulu)
  timer = setTimeout(() => {
    runWatchCycle(bot).catch((e) => console.error('[watch] error:', e));
    timer = setInterval(() => {
      runWatchCycle(bot).catch((e) => console.error('[watch] error:', e));
    }, CHECK_INTERVAL_MS);
  }, 2 * 60 * 1000);
  console.log(`[watch] scheduler aktif (interval ${CHECK_INTERVAL_MS / 3600000} jam)`);
};

export const watcherInfo = () => ({ running, intervalMs: CHECK_INTERVAL_MS });

/** Simpan snapshot saat user stalking manual (baseline awal). */
export const maybeSnapshot = (roleId, zoneId, result) => {
  try {
    const existing = store.snapshotGet(roleId, zoneId);
    if (!existing) store.snapshotSet(roleId, zoneId, snapshotOf(result));
  } catch {
    // non-fatal
  }
};
