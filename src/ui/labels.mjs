import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const HEROES = require('../data/heroes.json');

/**
 * Sumber label terpusat.
 *
 * Aturan penting: jangan pernah mengarang label. Kalau sebuah enum tidak punya
 * mapping yang terverifikasi, tampilkan kode mentahnya dengan label netral.
 * Sudah diperiksa dan sengaja TIDAK dipetakan:
 *  - `pvpType` (1, 2, 4, 9, 12, 17, 21, 39, 47, 88, 89, 164, 3030): tidak ada
 *    sumber publik tepercaya. Angka ditampilkan apa adanya.
 *  - `profile.gender` (1, 127): bukan enum 2 nilai, tidak diketahui artinya.
 *  - `profile.status` (150, 191, 230): tidak diketahui artinya.
 *  - `stats.heroes[].skinSource` (0, 1, 2, 9, 15, ...): tidak diketahui artinya.
 */

/** Nama mode. Belum ada mapping terverifikasi → "Mode <id>". */
export const modeName = (pvpType) => {
  const id = Number(pvpType);
  if (!Number.isSafeInteger(id)) return 'Mode ?';
  return `Mode ${id}`;
};

/**
 * Skin "baru" memakai skema ID berbeda dari CSV:
 *   prefix 1 + hero (3 digit) + indeks skin (2 digit), contoh 100110.
 * Terverifikasi pada 10+ ID: hero valid di heroes.json dan indeks >= 10.
 * Prefix 6 (8 digit) tidak konsisten (menunjuk hero 143–151 yang tidak ada),
 * jadi sengaja tidak diterjemahkan.
 */
export const legacySkinInfo = (skinId) => {
  const s = String(skinId ?? '');
  if (s.length !== 6 || !s.startsWith('1')) return null;
  const heroId = Number(s.slice(1, 4));
  const index = Number(s.slice(4));
  const hero = HEROES[String(heroId)];
  if (!hero || !Number.isSafeInteger(index) || index < 10) return null;
  return { heroId, heroName: hero, index };
};

/** Nama skin ringkas untuk halaman hero: "Miya · skin #10 (baru)". */
export const legacySkinLabel = (skinId) => {
  const info = legacySkinInfo(skinId);
  if (!info) return null;
  return `${info.heroName} · skin #${info.index} (baru)`;
};

/**
 * Nama rank dengan bintang: Mythic (7) -> "Mythic ⭐7".
 * Konsisten di semua UI; jenjang Mythic (Honor/Glory/Immortal) sudah di rankOf().
 */
export const starName = (rank) => {
  if (!rank?.fullName) return null;
  return Number.isFinite(rank.stars) && rank.stars !== null
    ? `${rank.name} ⭐${rank.stars}`
    : rank.fullName;
};

/** Label singkat lane mastery. id 6 = All Lanes (bukan "Alls"). */
export const LANE_SHORT = {
  1: 'EXP',
  2: 'Mid',
  3: 'Roam',
  4: 'Jungle',
  5: 'Gold',
  6: 'All',
};
