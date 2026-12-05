import { Keyboard } from 'grammy';
import { config } from '../config.mjs';

/** Keyboard menu utama (reply keyboard persisten). */
export const mainMenuKb = () =>
  new Keyboard()
    .text('🔍 Stalk ID')
    .text('🏅 Cek Rank')
    .row()
    .text('📖 Cara Cari ID')
    .text('❔ Bantuan')
    .resized();

/**
 * Tombol inline (API 9.4+: style warna; API 10.3+: disabled object).
 * style: 'danger' (merah) | 'success' (hijau) | 'primary' (biru).
 * disabled harus berupa object DisabledButton ({}), bukan true.
 */
export const btn = (text, callbackData, { disabled = false, style } = {}) => {
  const b = { text, callback_data: callbackData };
  if (disabled) {
    b.disabled = {};
    delete b.callback_data; // tombol disabled murni, tanpa aksi
  } else if (style) {
    b.style = style;
  }
  return b;
};

/** Tombol di bawah kartu /stalk — berwarna (API 9.4). */
export const stalkCardKb = (roleId, zoneId, { refreshDisabled = false, refreshLabel = '🔄 Refresh' } = {}) => ({
  inline_keyboard: [
    [
      btn('📊 Stats', `s:${roleId}:${zoneId}`, { style: 'primary' }),
      btn('🦸 Heroes', `h:${roleId}:${zoneId}:0`, { style: 'primary' }),
      btn('🎨 Skins', `i:${roleId}:${zoneId}:0`, { style: 'primary' }),
      btn('⚔️ Matches', `m:${roleId}:${zoneId}:0`, { style: 'primary' }),
    ],
    [
      refreshDisabled
        ? btn(refreshLabel, '', { disabled: true })
        : btn(refreshLabel, `r:${roleId}:${zoneId}`, { style: 'success' }),
      btn('🖼️ Poster', `po:${roleId}:${zoneId}`, { style: 'success' }),
      btn('🗑️', `x:0`, { style: 'danger' }),
    ],
  ],
});

/** Navigasi halaman sub (stats/heroes/matches) + pagination. */
/** Navigasi halaman sub (stats/heroes/matches) + pagination. `step` harus sama dengan ukuran halaman. */
export const pageKb = (action, roleId, zoneId, offset, hasMore, hasPrev, step = 10) => {
  const rows = [];
  const nav = [];
  if (hasPrev) nav.push(btn('⬅️', `${action}:${roleId}:${zoneId}:${Math.max(0, offset - step)}`, { style: 'primary' }));
  if (hasMore) nav.push(btn('➡️', `${action}:${roleId}:${zoneId}:${offset + step}`, { style: 'primary' }));
  if (nav.length) rows.push(nav);
  rows.push([btn('🔙 Profil', `p:${roleId}:${zoneId}`, { style: 'success' })]);
  return { inline_keyboard: rows };
};

export const backKb = (roleId, zoneId) => ({
  inline_keyboard: [[btn('🔙 Profil', `p:${roleId}:${zoneId}`, { style: 'success' })]],
});

/** Keyboard halaman skins: pagination + tombol kategori + kembali. */
export const skinsPageKb = (roleId, zoneId, offset, hasMore, hasPrev) => {
  const rows = [];
  const nav = [];
  if (hasPrev) nav.push(btn('⬅️', `i:${roleId}:${zoneId}:${Math.max(0, offset - 10)}`, { style: 'primary' }));
  if (hasMore) nav.push(btn('➡️', `i:${roleId}:${zoneId}:${offset + 10}`, { style: 'primary' }));
  if (nav.length) rows.push(nav);
  rows.push([
    btn('🏷️ Kategori', `ck:${roleId}:${zoneId}:0`, { style: 'primary' }),
    btn('🔙 Profil', `p:${roleId}:${zoneId}`, { style: 'success' }),
  ]);
  return { inline_keyboard: rows };
};

/**
 * Keyboard menu kategori.
 * Tanpa roleId → kategori seluruh katalog skin (prefix cx / c).
 * Dengan roleId → hanya kategori milik player itu (prefix ck).
 */
export const categoryMenuKb = (stats, offset = 0, { roleId = null, zoneId = null } = {}) => {
  const perPage = 9;
  const page = stats.slice(offset, offset + perPage);
  const scoped = Number.isSafeInteger(roleId);
  const prefix = scoped ? 'ck' : 'cx';
  const rows = [];
  for (let i = 0; i < page.length; i += 3) {
    rows.push(
      page
        .slice(i, i + 3)
        .map((c) =>
          btn(`${c.name} (${c.count})`, scoped ? `ck:${roleId}:${zoneId}:${c.name}:0` : `c:${c.name}:0`, { style: 'primary' }),
        ),
    );
  }
  const nav = [];
  if (offset > 0) nav.push(btn('⬅️', `${prefix}:${Math.max(0, offset - perPage)}`, { style: 'success' }));
  if (offset + perPage < stats.length) nav.push(btn('➡️', `${prefix}:${offset + perPage}`, { style: 'success' }));
  if (nav.length) rows.push(nav);
  if (scoped) rows.push([btn('🔙 Profil', `p:${roleId}:${zoneId}`, { style: 'success' })]);
  return { inline_keyboard: rows };
};

/** Keyboard daftar skin hasil pencarian/kategori/hero: pagination khusus. */
export const skinListKb = (action, key, offset, hasMore, hasPrev, extraRows = []) => {
  const rows = [];
  const nav = [];
  if (hasPrev) nav.push(btn('⬅️', `${action}:${key}:${Math.max(0, offset - 10)}`, { style: 'primary' }));
  if (hasMore) nav.push(btn('➡️', `${action}:${key}:${offset + 10}`, { style: 'primary' }));
  if (nav.length) rows.push(nav);
  rows.push(...extraRows);
  return { inline_keyboard: rows };
};

/** Batas cooldown refresh per user (in-memory). */
const lastRefresh = new Map();

export const refreshAllowed = (userId, roleId, zoneId) => {
  const key = `${userId}:${roleId}:${zoneId}`;
  const last = lastRefresh.get(key) ?? 0;
  const passed = Date.now() - last;
  if (userId === config.adminId) return { allowed: true };
  if (passed < config.refreshCooldownMs) return { allowed: false, waitSeconds: Math.ceil((config.refreshCooldownMs - passed) / 1000) };
  return { allowed: true };
};

export const markRefresh = (userId, roleId, zoneId) => {
  lastRefresh.set(`${userId}:${roleId}:${zoneId}`, Date.now());
};

export const refreshCooldownLeft = (userId, roleId, zoneId) => {
  const key = `${userId}:${roleId}:${zoneId}`;
  const last = lastRefresh.get(key) ?? 0;
  const left = config.refreshCooldownMs - (Date.now() - last);
  return userId === config.adminId ? 0 : Math.max(0, left);
};

/** Menu utama panel owner (inline, edit-in-place). */
export const ownerMenuKb = () => ({
  inline_keyboard: [
    [
      btn('📊 Statistik', 'ow:stats', { style: 'primary' }),
      btn('👥 Pengguna', 'ow:users:0', { style: 'primary' }),
    ],
    [
      btn('🚫 Blokir', 'ow:blocked', { style: 'danger' }),
      btn('📣 Broadcast', 'ow:bcast', { style: 'success' }),
    ],
    [btn('🗑️ Tutup', 'ow:close', { style: 'danger' })],
  ],
});

/** Keyboard daftar pengguna (pagination) + kembali ke menu owner. */
export const ownerUsersKb = (offset, hasMore, hasPrev, perPage = 8) => {
  const rows = [];
  const nav = [];
  if (hasPrev) nav.push(btn('⬅️', `ow:users:${Math.max(0, offset - perPage)}`, { style: 'primary' }));
  if (hasMore) nav.push(btn('➡️', `ow:users:${offset + perPage}`, { style: 'primary' }));
  if (nav.length) rows.push(nav);
  rows.push([btn('🔙 Menu Owner', 'ow:menu', { style: 'success' })]);
  return { inline_keyboard: rows };
};

/** Keyboard konfirmasi broadcast: kirim / batal. */
export const ownerBcastConfirmKb = () => ({
  inline_keyboard: [
    [
      btn('✅ Kirim', 'ow:bcast:go', { style: 'success' }),
      btn('❌ Batal', 'ow:menu', { style: 'danger' }),
    ],
  ],
});

/** Keyboard status broadcast saat berjalan: batal di tengah jalan. */
export const ownerBcastRunningKb = () => ({
  inline_keyboard: [[btn('🛑 Batalkan', 'ow:bcast:cancel', { style: 'danger' })]],
});

