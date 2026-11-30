/**
 * Aset visual resmi untuk poster: badge tag skin, emblem collector/rank,
 * border avatar, ikon role & lane — semuanya dari sumber publik (wiki + Sparkies01),
 * dengan cache disk. Pola ambil dari implementasi OmnifyLabs (pastebin publik).
 */
import fs from 'node:fs';
import path from 'node:path';

const CACHE_DIR = path.join(process.cwd(), 'cache', 'poster');
const BADGE_DIR = path.join(CACHE_DIR, 'badges');
const CACHE_TTL_MS = 14 * 24 * 60 * 60 * 1000;
// VPS diblokir Fastly (403 langsung) — pakai mirror i0.wp.com seperti implementasi Omnify.
const WIKI_IMG_BASE = 'https://i0.wp.com/static.wikia.nocookie.net/mobile-legends/images/';
const SPARKIES_RAW = 'https://raw.githubusercontent.com/Sparkies01/Tags/main/images/';
const HTTP_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/135.0.0.0 Safari/537.36',
};

const ensureDirs = () => fs.mkdirSync(BADGE_DIR, { recursive: true });

const readJsonSafe = (f) => {
  try {
    return JSON.parse(fs.readFileSync(f, 'utf8'));
  } catch {
    return null;
  }
};

/** Unduh file gambar ke cache jika belum ada. Return path lokal atau null. */
export const fetchImageToCache = async (url, subdir = BADGE_DIR) => {
  if (!url) return null;
  ensureDirs();
  const name = url.split('/').pop().replace(/[^a-zA-Z0-9._-]/g, '_');
  const dest = path.join(subdir, name);
  if (fs.existsSync(dest) && fs.statSync(dest).size > 0) return dest;
  try {
    const res = await fetch(url, { headers: HTTP_HEADERS, signal: AbortSignal.timeout(15000) });
    if (!res.ok) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length < 100) return null;
    fs.writeFileSync(dest, buf);
    return dest;
  } catch {
    return null;
  }
};

// ---- Badge tag skin (fallback resmi dari wiki + Sparkies01) ----
const WIKI_TAG_FILES = {
  legend: '3/33/Legend_Skin_Tag.png',
  prime: '3/30/PRIME_Skin_Tag.png',
  kof: '7/7f/KOF_Skin_Tag.png',
  theaspirants: 'e/e9/The_Aspirants_Skin_Tag.png',
  theexorcists: '6/6e/The_Exorcists_Skin_Tag.png',
  narutoshippuden: '1/1d/Naruto_Shippuden_Skin_Tag.png',
  jujutsukaisen: '7/74/Jujutsu_Kaisen_Skin_Tag.png',
  attackontitan: '1/15/Attack_on_Titan_Skin_Tag.png',
  transformers: '7/70/Transformers_Skin_Tag.png',
  saintseiya: 'f/fc/Saint_Seiya_Skin_Tag.png',
  starwars: '6/67/Star_Wars_Skin_Tag.png',
  kungfupanda: '3/3d/Kung_Fu_Panda_Skin_Tag.png',
  ducati: 'b/b3/Ducati_Skin_Tag.png',
  abyss: '0/04/ABYSS_Skin_Tag.png',
  dawningstars: '0/0e/Dawning_Stars_Skin_Tag.png',
  mistbenders: '2/2c/Mistbenders_Skin_Tag.png',
  soulvessels: '1/18/Soul_Vessels_Skin_Tag.png',
  collector: '4/4c/Collector_Skin_Tag.png',
  luckybox: 'c/cf/Luckybox_Skin_Tag.png',
  zodiac: '2/2c/Zodiac_Skin_Tag.png',
  lightborn: '5/54/Lightborn_Skin_Tag.png',
  saber: '7/7f/S.A.B.E.R._Skin_Tag.png',
  venom: '8/87/V.E.N.O.M._Skin_Tag.png',
  stun: '1/1b/S.T.U.N._Skin_Tag.png',
  epic: '6/6e/Epic_Skin_Tag.png',
  special: 'e/ed/Special_Skin_Tag.png',
  elite: 'a/a1/Elite_Skin_Tag.png',
  mpl: '8/8a/MPL_Skin_Tag.png',
  m1: '0/06/M1_Skin_Tag.png',
  m2: '4/4e/M2_Skin_Tag.png',
  m3: 'b/b5/M3_Skin_Tag.png',
  m4: '6/62/M4_Skin_Tag.png',
  m5: 'd/d2/M5_Skin_Tag.png',
  m6: 'd/de/M6_Skin_Tag.png',
  valentine: '8/8d/Valentine_Skin_Tag.png',
};

// Badge tambahan via Sparkies01 (nama file langsung)
const SPARKIES_TAGS = {
  m7: 'M7.png',
  spongebob: 'SpongeBob SquarePants.png',
  hunterxhunter: 'Hunter x Hunter.png',
  starlight: 'Starlight Star.png',
  collector10th: 'Collector 10th.png',
  collectortitans: 'Collector Titans.png',
  atomic: 'Atomic.png',
  sparkle: 'SPARKLE.png',
  sanrio: 'Sanrio Characters.png',
  champion: 'Champion.png',
  seasons: 'Seasons.png',
  christmas: 'Christmas.png',
  summer: 'Summer.png',
  lunarfest: 'Lunar Fest.png',
  anniversary: 'Anniversary.png',
  beyontheclouds: 'Beyond the Clouds.png',
  neobeasts: 'NeoBeasts.png',
  neymarjr: 'Neymar Jr.png',
  mannypacquiao: 'Manny Pacquiao.png',
  streetfighter: 'Street Fighter.png',
  limited: 'Limited.png',
};

/** Mapping kategori skins.json -> key badge. */
const CATEGORY_BADGE_KEY = {
  Legend: 'legend',
  Collector: 'collector',
  Luckybox: 'luckybox',
  Zodiac: 'zodiac',
  Lightborn: 'lightborn',
  KOF: 'kof',
  Naruto: 'narutoshippuden',
  'Attack on Titan': 'attackontitan',
  Transformers: 'transformers',
  'Star Wars': 'starwars',
  'Kung Fu Panda': 'kungfupanda',
  'Saint Seiya': 'saintseiya',
  Sanrio: 'sanrio',
  Starlight: 'starlight',
  MPL: 'mpl',
  Christmas: 'christmas',
  Summer: 'summer',
  'Lunar Fest': 'lunarfest',
  Anniversary: 'anniversary',
  'Dawning Stars': 'dawningstars',
  Mistbenders: 'mistbenders',
  Exorcist: 'theexorcists',
  'Beyond the Clouds': 'beyontheclouds',
  'S.T.U.N.': 'stun',
  Atomic: 'atomic',
  Abyss: 'abyss',
  Ducati: 'ducati',
  Champion: 'champion',
  Neobeasts: 'neobeasts',
  'Soul Vessels': 'soulvessels',
  'Manny Pacquiao': 'mannypacquiao',
  'Jujutsu Kaisen': 'jujutsukaisen',
  'Hunter x Hunter': 'hunterxhunter',
  'Neymar Jr': 'neymarjr',
  Sparkle: 'sparkle',
  SpongeBob: 'spongebob',
  'M Series': 'm2', // M-series generik: pakai M2 (m3 dst dicari by name di bawah)
  'M-World': 'm2',
  Aspirants: 'theaspirants',
  Limited: 'limited',
  Epic: 'epic',
  Special: 'special',
  Elite: 'elite',
};

/** URL badge utk skin (kategori + nama). Return URL string atau null. */
export const badgeUrlForSkin = (category, skinName) => {
  const n = String(skinName || '').toLowerCase();
  // M-series spesifik: "Thunder Ascendant" dkk tidak bisa; tapi nama "M3"-like tak ada di nama skin.
  const key = CATEGORY_BADGE_KEY[category];
  if (!key) return null;
  if (WIKI_TAG_FILES[key]) return `${WIKI_IMG_BASE}${WIKI_TAG_FILES[key]}`;
  if (SPARKIES_TAGS[key]) return `${SPARKIES_RAW}${encodeURIComponent(SPARKIES_TAGS[key])}`;
  return null;
};

// ---- Emblem collector & rank (wiki) ----
const COLLECTOR_EMBLEM_FILES = {
  amateurcollector: 'e/e3/Amateur_Collector.png',
  juniorcollector: '0/00/Junior_Collector.png',
  seniorcollector: '1/1f/Seasoned_Collector.png',
  expertcollector: '3/3a/Expert_Collector.png',
  renownedcollector: '4/4b/Renowned_Collector.png',
  exaltedcollector: '8/8a/Exalted_Collector.png',
  megacollector: 'a/a0/Mega_Collector.png',
  worldcollector: '5/5a/World_Collector.png',
};

const RANK_EMBLEM_FILES = {
  warrior: '2/26/Epic.png', // hash Warrior.png tidak ada; fallback ke Epic
  elite: '2/26/Elite.png',
  master: '2/28/Master.png',
  grandmaster: '2/28/Grandmaster.png',
  epic: '2/26/Epic.png',
  legend: '1/10/Legend.png',
  mythic: 'e/ec/Mythic.png',
  mythicalhonor: 'c/c8/Mythical_Honor.png',
  mythicalglory: '4/42/Mythical_Glory.png',
  mythicalimmortal: '3/3c/Mythical_Immortal.png',
};

const AVATAR_BORDER_FILES = {
  celestial: '7/72/Celestial_Level_Avatar_Border.png',
  legend: '6/63/Legend_Avatar_Border.png',
};

// Lane mastery icons (mlbbdex resmi: /visuels/lanes/<lane>.webp)
const LANE_ICON_URLS = {
  1: 'https://mlbbdex.com/visuels/lanes/exp.webp',
  2: 'https://mlbbdex.com/visuels/lanes/mid.webp',
  3: 'https://mlbbdex.com/visuels/lanes/roam.webp',
  4: 'https://mlbbdex.com/visuels/lanes/jungle.webp',
  5: 'https://mlbbdex.com/visuels/lanes/gold.webp',
};

// Role emblem icons (mlbbdex resmi)
const ROLE_ICON_URLS = {
  tank: 'https://mlbbdex.com/visuels/emblemes/tank-emblem.webp',
  fighter: 'https://mlbbdex.com/visuels/emblemes/fighter-emblem.webp',
  assassin: 'https://mlbbdex.com/visuels/emblemes/assassin-emblem.webp',
  mage: 'https://mlbbdex.com/visuels/emblemes/mage-emblem.webp',
  marksman: 'https://mlbbdex.com/visuels/emblemes/marksman-emblem.webp',
  support: 'https://mlbbdex.com/visuels/emblemes/support-emblem.webp',
};

/** Collection tier dari level (referensi OmnifyLabs). */
const COLLECTION_TIERS = [
  ['Amateur Collector', 'Kolektor Amatir', 1, 5],
  ['Junior Collector', 'Kolektor Junior', 6, 10],
  ['Senior Collector', 'Kolektor Senior', 11, 15],
  ['Expert Collector', 'Kolektor Ahli', 16, 20],
  ['Renowned Collector', 'Kolektor Ternama', 21, 25],
  ['Exalted Collector', 'Kolektor Terhormat', 26, 30],
  ['Mega Collector', 'Kolektor Juragan', 31, 35],
  ['World Collector', 'Kolektor Sultan', 36, 40],
  ['Galaxy Collector', 'Kolektor Jagat', 41, 9999],
];

export const collectionTierOf = (level) => {
  const lv = Number(level);
  if (!Number.isFinite(lv) || lv <= 0) return null;
  const g = COLLECTION_TIERS.find(([, , s, e]) => lv >= s && lv <= e);
  if (!g) return null;
  const key = g[0].toLowerCase().replace(/\s+/g, '');
  return {
    name: g[0],
    nameId: g[1],
    level: lv,
    emblemUrl: COLLECTOR_EMBLEM_FILES[key]
      ? `${WIKI_IMG_BASE}${COLLECTOR_EMBLEM_FILES[key]}`
      : null,
  };
};

export const rankEmblemUrlOf = (rankName) => {
  const key = String(rankName || '')
    .toLowerCase()
    .replace(/[^a-z]/g, '');
  const file =
    RANK_EMBLEM_FILES[key === 'mythicalglory' ? 'mythicalglory' : key] ??
    (key.startsWith('mythical') ? RANK_EMBLEM_FILES.mythicalglory : null);
  return file ? `${WIKI_IMG_BASE}${file}` : null;
};

export const avatarBorderUrlOf = (level) => {
  // Level 100+ / glory 25+ = celestial, selain itu legend (pola Omnify)
  const file = Number(level) >= 100 ? AVATAR_BORDER_FILES.celestial : AVATAR_BORDER_FILES.legend;
  return `${WIKI_IMG_BASE}${file}`;
};

export const laneIconUrlOf = (styleId) => LANE_ICON_URLS[styleId] ?? null;
export const roleIconUrlOf = (roleKey) => ROLE_ICON_URLS[roleKey] ?? null;

export const AVATAR_CDN_BASE = 'https://akmpicture.youngjoygame.com';
export const resolveAvatarUrl = (facePath) => {
  if (!facePath) return null;
  if (/^https?:\/\//i.test(facePath)) return facePath;
  return `${AVATAR_CDN_BASE}/${facePath.replace(/^\/+/, '')}`;
};
