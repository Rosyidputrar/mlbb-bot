/**
 * Poster Card HD gaya OmnifyLabs (ditiru dari source publik pastebin, watermark diganti).
 * Layout: banner splash art di header, avatar+identitas kiri atas, pilar Collector+Rank kiri,
 * kolom tengah (spec 2x2, role stats 6 slot, seri langka), top-8 hero kanan (3+5),
 * section bar, grid skin dengan badge tier resmi, footer.
 *
 * Keputusan akurat vs Omnify:
 * - Rank tertinggi dari peakRank (tag 15, cocok in-game), BUKAN tag 148 seperti Omnify (salah).
 * - Tanpa estimasi diamond. Usia akun ditampilkan sebagai estimasi timestamp skin pertama.
 */
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { createCanvas, GlobalFonts, loadImage } from '@napi-rs/canvas';
import { starName } from '../ui/labels.mjs';
import {
  getHeroSkinImages,
  prefetchAllHeroSkins,
  fetchSkinImage,
  heroIconUrl,
  getHeroHeadUrls,
  fetchHeroImage,
  pruneCache,
} from './assets.mjs';
import {
  badgeUrlForSkin,
  fetchImageToCache,
  collectionTierOf,
  rankEmblemUrlOf,
  avatarBorderUrlOf,
  laneIconUrlOf,
  roleIconUrlOf,
  resolveAvatarUrl,
} from './emblems.mjs';

const require = createRequire(import.meta.url);
const HEROES = require('../data/heroes.json');
const SKINS = require('../data/skins.json');
const heroName = (id) => HEROES[String(id)] ?? `Hero ${id}`;

const FONT_REG = '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf';
const FONT_BOLD = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf';
const FONT_EMOJI = '/usr/share/fonts/truetype/noto/NotoColorEmoji.ttf';

let fontsReady = false;
const ensureFonts = () => {
  if (fontsReady) return;
  if (fs.existsSync(FONT_REG)) GlobalFonts.registerFromPath(FONT_REG, 'DejaVu');
  if (fs.existsSync(FONT_BOLD)) GlobalFonts.registerFromPath(FONT_BOLD, 'DejaVu', { weight: 'bold' });
  if (fs.existsSync(FONT_EMOJI)) GlobalFonts.registerFromPath(FONT_EMOJI, 'NotoColorEmoji');
  fontsReady = true;
};

const UI_FONT = 'DejaVu, "NotoColorEmoji", sans-serif';

// ---------- palette (dari OmnifyLabs) ----------
const PALETTE = {
  bgTop: '#1b469e',
  bgMid: '#2255bc',
  bgBot: '#153780',
  surface: 'rgba(28, 70, 154, 0.82)',
  surfaceDeep: 'rgba(19, 49, 116, 0.88)',
  recessed: 'rgba(17, 45, 108, 0.62)',
  subTile: 'rgba(34, 80, 170, 0.72)',
  hairline: 'rgba(196, 228, 255, 0.38)',
  hairlineSoft: 'rgba(196, 228, 255, 0.22)',
  gold: '#f4cd6b',
  goldLight: '#ffe594',
  goldHairline: 'rgba(248, 212, 114, 0.64)',
  goldTint: 'rgba(248, 212, 114, 0.16)',
  textPrimary: '#ffffff',
  textSecondary: '#dfeeff',
  textMuted: '#b4d2fa',
  wrHigh: '#68f7b0',
  wrMid: '#ffe082',
  wrLow: '#ff9696',
};

const TIER_BORDERS = {
  legend: { colors: ['#f8e29b', '#d9962b', '#f5d276'], width: 2.0 },
  grand: { colors: ['#ccb2ff', '#7aa9f5', '#e8be66'], width: 1.7 },
  exquisite: { colors: ['#f2d68d', '#c78329', '#ebd082'], width: 1.5 },
  deluxe: { colors: ['#7ea8e0', '#4f7bb8', '#7ea8e0'], width: 1.15 },
  exceptional: { colors: ['rgba(155, 190, 236, 0.55)', 'rgba(98, 138, 196, 0.45)'], width: 1.0 },
  common: { colors: ['rgba(152, 180, 220, 0.36)', 'rgba(104, 132, 174, 0.32)'], width: 1.0 },
};

const ROLE_SHORT = { tank: 'Tank', fighter: 'Fighter', assassin: 'Assn', mage: 'Mage', marksman: 'MM', support: 'Supp' };
const ROLE_ORDER = ['support', 'tank', 'mage', 'marksman', 'assassin', 'fighter'];

const SHORT_SERIES = {
  'Attack on Titan': 'AoT',
  Transformers: 'Transf.',
  'Jujutsu Kaisen': 'JJK',
  'Hunter x Hunter': 'HxH',
  'The Aspirants': 'Aspirants',
  'The Exorcists': 'Exorcists',
  'Kung Fu Panda': 'KFP',
  'M Series': 'M-Series',
  'M-World': 'M-World',
  Collector: 'Collector',
  Luckybox: 'Lucky Box',
  Starlight: 'Starlight',
  SpongeBob: 'SpongeBob',
};

const QUALITY_CATEGORY = {
  legend: 'Legend', grand: 'Grand', exquisite: 'Exquisite', deluxe: 'Deluxe',
  exceptional: 'Exceptional', common: 'Common',
};
// kategori skins.json -> nama quality tier protokol
const CATEGORY_QUALITY = {
  Legend: 'legend', Grand: 'grand', Collector: 'exquisite', Luckybox: 'exquisite',
  Zodiac: 'deluxe', Lightborn: 'deluxe', KOF: 'deluxe', Naruto: 'deluxe',
  'Attack on Titan': 'deluxe', Transformers: 'deluxe', 'Star Wars': 'deluxe',
  'Kung Fu Panda': 'deluxe', 'Saint Seiya': 'deluxe', Sanrio: 'deluxe',
  'S.T.U.N.': 'deluxe', Atomic: 'deluxe', Abyss: 'deluxe', Ducati: 'deluxe',
  Champion: 'deluxe', Neobeasts: 'deluxe', 'Soul Vessels': 'deluxe',
  'Dawning Stars': 'grand', Mistbenders: 'grand', Exorcist: 'grand',
  'Beyond the Clouds': 'grand', Aspirants: 'grand', 'M Series': 'grand',
  'M-World': 'grand', SpongeBob: 'deluxe', Sparkle: 'deluxe',
  Starlight: 'exceptional', Season: 'exceptional', Special: 'exceptional',
  MPL: 'exceptional', Christmas: 'exceptional', Summer: 'exceptional',
  'Lunar Fest': 'exceptional', Anniversary: 'exceptional', Limited: 'exceptional',
  'Hunter x Hunter': 'deluxe', 'Neymar Jr': 'grand', 'Manny Pacquiao': 'deluxe',
  Epic: 'exceptional', Elite: 'common', Basic: 'common',
};

// ---------- helpers ----------
const num = (n) => (Number.isFinite(Number(n)) ? Number(n).toLocaleString('id-ID') : '-');
const esc = (s) => String(s ?? '');
const compact = (n) => {
  const v = Number(n) || 0;
  if (v >= 1000000) return `${(v / 1000000).toFixed(1)}M`;
  if (v >= 1000) return `${(v / 1000).toFixed(1)}k`;
  return String(v);
};
const wrColor = (wr) => {
  const n = Number(wr);
  if (!Number.isFinite(n)) return PALETTE.textMuted;
  if (n >= 55) return PALETTE.wrHigh;
  if (n >= 50) return PALETTE.wrMid;
  return PALETTE.wrLow;
};

const roundRectPath = (ctx, x, y, w, h, r) => {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, rad);
};

const drawMattePanel = (ctx, x, y, w, h, radius = 14, opts = {}) => {
  ctx.save();
  roundRectPath(ctx, x, y, w, h, radius);
  if (opts.gradient) {
    const g = ctx.createLinearGradient(x, y, x, y + h);
    g.addColorStop(0, opts.fillTop || PALETTE.surface);
    g.addColorStop(1, opts.fillBot || PALETTE.surfaceDeep);
    ctx.fillStyle = g;
  } else {
    ctx.fillStyle = opts.fill || PALETTE.surface;
  }
  ctx.fill();
  ctx.lineWidth = opts.lineWidth || 1;
  ctx.strokeStyle = opts.stroke || PALETTE.hairline;
  ctx.stroke();
  if (opts.topHighlight) {
    ctx.beginPath();
    ctx.moveTo(x + radius, y + 0.8);
    ctx.lineTo(x + w - radius, y + 0.8);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  ctx.restore();
};

const drawText = (ctx, text, x, y, { size = 14, bold = false, weight = null, color = PALETTE.textPrimary, align = 'left', maxWidth = null } = {}) => {
  ctx.font = `${bold ? 'bold ' : ''}${weight ?? ''} ${size}px ${UI_FONT}`.replace('  ', ' ');
  ctx.fillStyle = color;
  ctx.textAlign = align;
  const s = esc(text);
  if (maxWidth && ctx.measureText(s).width > maxWidth) {
    let t = s;
    while (t.length > 1 && ctx.measureText(`${t}…`).width > maxWidth) t = t.slice(0, -1);
    ctx.fillText(`${t}…`, x, y);
    return;
  }
  ctx.fillText(s, x, y);
};

const drawImageCover = (ctx, img, x, y, w, h, alignX = 0.5, alignY = 0.5) => {
  if (!img) return;
  const ratio = img.width / img.height;
  const boxRatio = w / h;
  let sx = 0, sy = 0, sw = img.width, sh = img.height;
  if (ratio > boxRatio) {
    sw = img.height * boxRatio;
    sx = (img.width - sw) * alignX;
  } else {
    sh = img.width / boxRatio;
    sy = (img.height - sh) * alignY;
  }
  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
};

const drawImageContain = (ctx, img, x, y, w, h, alignX = 0.5, alignY = 0.5) => {
  if (!img) return;
  const scale = Math.min(w / img.width, h / img.height);
  const dw = img.width * scale;
  const dh = img.height * scale;
  ctx.drawImage(img, x + (w - dw) * alignX, y + (h - dh) * alignY, dw, dh);
};

const drawStar = (ctx, cx, cy, outerR, innerR, color) => {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const a = (Math.PI / 5) * i - Math.PI / 2;
    const px = cx + r * Math.cos(a);
    const py = cy + r * Math.sin(a);
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
};

const loadSafe = async (path) => {
  if (!path) return null;
  try {
    return await loadImage(path);
  } catch {
    return null;
  }
};

/** Kumpulkan skin player lengkap dengan quality tier & badge. */
const buildSkinList = (skinIds) => {
  const seen = new Set();
  const list = [];
  for (const raw of skinIds) {
    const id = String(raw);
    if (seen.has(id)) continue;
    seen.add(id);
    const meta = SKINS[id];
    if (!meta) continue; // skin baru tak termapped: dilewati
    const quality = CATEGORY_QUALITY[meta.category] ?? 'common';
    list.push({ id, name: meta.name, heroId: meta.heroId, category: meta.category, quality, badgeUrl: badgeUrlForSkin(meta.category, meta.name) });
  }
  return list;
};

// urutan tampil di grid: tier tertinggi dulu lalu nomor skin
const QUALITY_ORDER = { legend: 0, grand: 1, exquisite: 2, deluxe: 3, exceptional: 4, common: 5 };
const sortShowcase = (list) =>
  [...list].sort((a, b) => QUALITY_ORDER[a.quality] - QUALITY_ORDER[b.quality] || Number(a.id) - Number(b.id));

const tierBorderKey = (q) => TIER_BORDERS[q] ? q : 'common';

/** Usia akun (estimasi) dari timestamp skin pertama. */
const accountAgeFromSkins = (profileRawFields, skinItems) => {
  let first = null;
  let pre2019 = 0;
  for (const it of skinItems) {
    const f = it.fields || [];
    const t4 = f.find((x) => x.tag === 4);
    const ts = t4 ? Number(t4.v) : null;
    if (ts && ts > 1451606400) {
      if (!first || ts < first) first = ts;
    } else {
      pre2019++;
    }
  }
  if (!first) return null;
  const start = first * 1000;
  let years = new Date().getUTCFullYear() - new Date(start).getUTCFullYear();
  const anniv = new Date(start);
  anniv.setUTCFullYear(new Date(start).getUTCFullYear() + years);
  if (anniv.getTime() > Date.now()) {
    years -= 1;
    anniv.setUTCFullYear(new Date(start).getUTCFullYear() + years);
  }
  const days = Math.max(0, Math.floor((Date.now() - anniv.getTime()) / 86400000));
  const parts = [];
  if (years > 0) parts.push(`${years} Tahun`);
  parts.push(`${days} Hari`);
  return {
    text: parts.join(' '),
    dateIso: new Date(start).toISOString().slice(0, 10),
    isOg: pre2019 > 0,
  };
};

/**
 * Render poster utama gaya OmnifyLabs.
 * @param {object} data hasil m.stalk()
 * @param {object} opts { maxSkins=50, cols=10, watermark='MLBB Stalker Bot', onProgress }
 */
export const renderPoster = async (data, opts = {}) => {
  ensureFonts();
  const maxSkins = opts.maxSkins ?? 50;
  const cols = opts.cols ?? 10;
  const watermark = opts.watermark ?? 'MLBB Stalker Bot';
  const onProgress = opts.onProgress ?? (() => {});
  const p = data.profile ?? {};
  const s = data.stats ?? {};

  // ---------- data preparation ----------
  onProgress('menyiapkan data skin');
  const allSkins = buildSkinList(p.skins ?? []);
  const displaySkins = sortShowcase(allSkins).slice(0, maxSkins);
  const q = { legend: 0, grand: 0, exquisite: 0, deluxe: 0, exceptional: 0, common: 0 };
  for (const sk of allSkins) q[sk.quality] = (q[sk.quality] ?? 0) + 1;

  // usia akun
  const t92 = p.raw?.[0]?.fields?.find((n) => n.tag === 92);
  const skinItems = t92?.items ?? [];
  const age = accountAgeFromSkins(null, skinItems);

  // hero favorit top 8 (dengan skin terpakai)
  const topHeroes = [...(s.heroes ?? [])]
    .filter((h) => h && h.heroId && h.matches > 0)
    .sort((a, b) => b.matches - a.matches)
    .slice(0, 8)
    .map((h) => ({ ...h, winRate: h.matches ? Number(((h.wins / h.matches) * 100).toFixed(1)) : 0 }));

  // role stats dari hero map (roles dari mlbbdex meta)
  onProgress('mengunduh metadata hero');
  const heroDatas = new Map();
  const heroIds = [...new Set([...topHeroes.map((h) => h.heroId), ...(s.heroes ?? []).map((h) => h.heroId)])];
  await prefetchAllHeroSkins(heroIds, (msg) => onProgress(msg));
  const CONC = 4;
  for (let i = 0; i < heroIds.length; i += CONC) {
    const batch = heroIds.slice(i, i + CONC);
    const results = await Promise.allSettled(batch.map((h) => getHeroSkinImages(h)));
    batch.forEach((h, j) => heroDatas.set(h, results[j].status === 'fulfilled' ? results[j].value : null));
  }

  const ROLE_KEYS = { 1: 'support', 2: 'tank', 3: 'mage', 4: 'marksman', 5: 'assassin', 6: 'fighter' };
  // role hero diambil dari dex (roles); kita tidak punya roles di assets — gunakan mapping statis hero-role
  let HERO_ROLES = {};
  try {
    HERO_ROLES = require('./hero-roles.json');
  } catch {
    HERO_ROLES = {};
  }
  const roleBuckets = new Map(ROLE_ORDER.map((k) => [k, { key: k, matches: 0, wins: 0 }]));
  for (const h of s.heroes ?? []) {
    const rk = HERO_ROLES[String(h.heroId)]?.[0];
    const bucket = rk && roleBuckets.get(rk);
    if (!bucket) continue;
    bucket.matches += h.matches ?? 0;
    bucket.wins += h.wins ?? 0;
  }
  const totalRoleMatches = [...roleBuckets.values()].reduce((a, r) => a + r.matches, 0);
  const roleList = [...roleBuckets.values()]
    .map((r) => ({
      ...r,
      winRate: r.matches ? Number(((r.wins / r.matches) * 100).toFixed(1)) : 0,
      sharePct: totalRoleMatches ? Number(((r.matches / totalRoleMatches) * 100).toFixed(1)) : 0,
      iconPath: null,
    }))
    .sort((a, b) => b.matches - a.matches);
  if (roleList[0]) roleList[0].isPrimary = true;

  // badge showcase (seri langka/kolab): kategori langka dengan count >=2, ambil 6
  const badgeShowcase = [];
  const seenSeries = new Set();
  for (const sk of allSkins) {
    if (['legend', 'grand', 'exquisite', 'deluxe'].includes(sk.quality) === false) continue;
    const key = sk.category;
    if (seenSeries.has(key)) continue;
    seenSeries.add(key);
    const count = allSkins.filter((x) => x.category === key).length;
    if (count < 2) continue;
    badgeShowcase.push({ name: key, count, badgeUrl: sk.badgeUrl, isLegend: sk.quality === 'legend' });
    if (badgeShowcase.length >= 6) break;
  }

  // ---------- artwork & image download ----------
  onProgress('mengunduh artwork skin');
  const pathByUrl = new Map();
  const urls = new Set();
  const skinUrlFor = (sk) => {
    const data = heroDatas.get(sk.heroId);
    if (!data) return null;
    return (
      data.images?.[sk.id] ??
      (sk.name
        ? data.byName?.[sk.name.toLowerCase()] ??
          data.byName?.[sk.name.toLowerCase().replace(/\s+/g, '')] ??
          // fallback terakhir: cocokkan nama dgn ejaan dex via fuzzy prefix (3 kata pertama)
          matchLooseName(data, sk.name)
        : null) ??
      null
    );
  };
  for (const sk of displaySkins) {
    const u = skinUrlFor(sk);
    if (u) {
      sk.imageUrl = u;
      urls.add(u);
    }
    if (sk.badgeUrl) urls.add(sk.badgeUrl);
  }
  // avatar, emblem, border, lane, role icons
  const avatarUrl = resolveAvatarUrl(p.facePath);
  if (avatarUrl) urls.add(avatarUrl);
  const coll = p.collection ?? {};
  const tier = collectionTierOf(coll.level);
  if (tier?.emblemUrl) urls.add(tier.emblemUrl);
  const peak = p.peakRank;
  const peakEmblemUrl = peak ? rankEmblemUrlOf(peak.name) : null;
  if (peakEmblemUrl) urls.add(peakEmblemUrl);
  const borderUrl = avatarBorderUrlOf(p.level ?? 0);
  urls.add(borderUrl);
  const lm = p.laneMastery;
  const primaryStyle = lm?.primary ?? null;
  const laneIconUrl = primaryStyle ? laneIconUrlOf(primaryStyle.id) : null;
  if (laneIconUrl) urls.add(laneIconUrl);
  for (const r of roleList) r.iconUrl = roleIconUrlOf(r.key);
  for (const r of roleList) if (r.iconUrl) urls.add(r.iconUrl);
  // hero card: skin terpakai, fallback icon hero default
  for (const h of topHeroes) {
    const data = heroDatas.get(h.heroId);
    const url = data?.images?.[String(h.skinId)] ?? data?.byName?.[String(SKINS[String(h.skinId)]?.name ?? '').toLowerCase()] ?? null;
    if (url) {
      h.equippedUrl = url;
      urls.add(url);
    }
    const iconUrl = await heroIconUrl(h.heroId);
    if (iconUrl) {
      h.heroIconUrl = iconUrl;
      urls.add(iconUrl);
    }
  }

  const urlList = [...urls];
  let done = 0;
  for (let i = 0; i < urlList.length; i += 12) {
    const batch = urlList.slice(i, i + 12);
    await Promise.allSettled(batch.map(async (u) => {
      const sub = u.includes('/badges/') || u.includes('Skin_Tag') || u.includes('Tags/') || u.includes('Collector') || u.includes('Immortal') || u.includes('Glory') || u.includes('Honor') || u.includes('Mythic.png') || u.includes('Legend.png') || u.includes('Border') || u.includes('emblem')
        ? new URL(import('node:path') ? 'file:///x' : 'x') && null // placeholder, semua ke cache/badges
        : null;
    }));
    done += batch.length;
    onProgress(`artwork ${done}/${urlList.length}`);
  }
  // unduh sederhana satu per satu (cache disk membuatnya murah setelah run pertama)
  await Promise.allSettled(urlList.map(async (u) => {
    const path = await fetchImageToCache(u);
    if (path) pathByUrl.set(u, path);
  }));
  const imgMap = new Map();
  for (const [u, path] of pathByUrl) {
    const img = await loadSafe(path);
    if (img) imgMap.set(u, img);
  }
  pruneCache();

  // ---------- canvas ----------
  onProgress('merender');
  const W = 1600;
  const PAD_X = 28;
  const HEADER_H = 656;
  const SECTION_BAR_H = 62;
  const GAP_X = 10;
  const GAP_Y = 10;
  const innerW = W - PAD_X * 2;
  const cardW = Math.floor((innerW - GAP_X * (cols - 1)) / cols);
  const cardH = Math.round(cardW * 1.62);
  const rows = displaySkins.length ? Math.ceil(displaySkins.length / cols) : 0;
  const gridH = rows ? rows * cardH + (rows - 1) * GAP_Y : 0;
  const FOOTER_H = 52;
  const gridStartY = HEADER_H + SECTION_BAR_H;
  const H = gridStartY + (gridH ? gridH + 22 : 16) + FOOTER_H;

  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext('2d');

  // 1. background royal blue
  const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
  bgGrad.addColorStop(0, PALETTE.bgTop);
  bgGrad.addColorStop(0.38, PALETTE.bgMid);
  bgGrad.addColorStop(1, PALETTE.bgBot);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);
  const gridAmbient = ctx.createRadialGradient(W * 0.5, HEADER_H + 140, 80, W * 0.5, HEADER_H + 140, 1020);
  gridAmbient.addColorStop(0, 'rgba(92, 162, 255, 0.24)');
  gridAmbient.addColorStop(1, 'rgba(27, 70, 158, 0)');
  ctx.fillStyle = gridAmbient;
  ctx.fillRect(0, HEADER_H, W, H - HEADER_H);

  // 2. banner: artwork skin terbaik (tertinggi tier) sebagai splash kanan atas
  const bannerSkin = displaySkins[0];
  const bannerImg = bannerSkin?.imageUrl ? imgMap.get(bannerSkin.imageUrl) : null;
  if (bannerImg) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, W, HEADER_H + 24);
    ctx.clip();
    const stageX = 430;
    const stageW = W - stageX;
    const g = ctx.createLinearGradient(stageX, 0, W, 0);
    g.addColorStop(0, 'rgba(34, 85, 188, 0.92)');
    g.addColorStop(0.45, 'rgba(34, 85, 188, 0.30)');
    g.addColorStop(1, 'rgba(34, 85, 188, 0.12)');
    ctx.fillStyle = g;
    ctx.fillRect(stageX, 0, stageW, HEADER_H + 24);
    drawImageCover(ctx, bannerImg, stageX, -40, stageW, HEADER_H + 60, 0.5, 0.2);
    // fade bawah & kiri
    const botFade = ctx.createLinearGradient(0, HEADER_H - 120, 0, HEADER_H + 24);
    botFade.addColorStop(0, 'rgba(27, 70, 158, 0)');
    botFade.addColorStop(0.75, 'rgba(27, 70, 158, 0.80)');
    botFade.addColorStop(1, PALETTE.bgTop);
    ctx.fillStyle = botFade;
    ctx.fillRect(0, HEADER_H - 120, W, 144);
    const leftFade = ctx.createLinearGradient(stageX, 0, stageX + 320, 0);
    leftFade.addColorStop(0, 'rgba(34, 85, 188, 0.95)');
    leftFade.addColorStop(1, 'rgba(34, 85, 188, 0)');
    ctx.fillStyle = leftFade;
    ctx.fillRect(stageX, 0, 320, HEADER_H + 24);
    const topFade = ctx.createLinearGradient(0, 0, 0, 96);
    topFade.addColorStop(0, 'rgba(22, 56, 130, 0.34)');
    topFade.addColorStop(1, 'rgba(22, 56, 130, 0)');
    ctx.fillStyle = topFade;
    ctx.fillRect(0, 0, W, 96);
    ctx.restore();
  }

  // 3. identitas kiri atas: avatar + nama + meta
  const frameX = 24;
  const frameY = 16;
  const frameSize = 108;
  const avatarImg = avatarUrl ? imgMap.get(avatarUrl) : null;
  const fallbackAvatarImg = topHeroes[0]?.heroIconUrl ? imgMap.get(topHeroes[0].heroIconUrl) : null;
  const borderImg = imgMap.get(borderUrl);
  ctx.save();
  const avRect = { x: frameX + 6, y: frameY + 6, w: frameSize - 12, h: frameSize - 12, r: 10 };
  roundRectPath(ctx, avRect.x, avRect.y, avRect.w, avRect.h, avRect.r);
  ctx.fillStyle = '#0d1c3d';
  ctx.fill();
  ctx.clip();
  if (avatarImg) drawImageCover(ctx, avatarImg, avRect.x, avRect.y, avRect.w, avRect.h, 0.5, 0.5);
  else if (fallbackAvatarImg) drawImageCover(ctx, fallbackAvatarImg, avRect.x, avRect.y, avRect.w, avRect.h, 0.5, 0.5);
  else {
    ctx.fillStyle = '#182f60';
    ctx.fillRect(avRect.x, avRect.y, avRect.w, avRect.h);
  }
  ctx.restore();
  if (borderImg) {
    drawImageContain(ctx, borderImg, frameX - 4, frameY - 4, frameSize + 8, frameSize + 8, 0.5, 0.5);
  } else {
    roundRectPath(ctx, avRect.x, avRect.y, avRect.w, avRect.h, avRect.r);
    ctx.lineWidth = 2;
    ctx.strokeStyle = PALETTE.gold;
    ctx.stroke();
  }

  const nameX = frameX + frameSize + 14;
  drawText(ctx, String(p.name ?? 'Player').replace(/\s+/g, ' ').trim(), nameX, 54, { size: 31, bold: true, maxWidth: profileNameMax(p.certified) });
  const nameW = ctx.measureText(esc(p.name ?? '')).width;
  if (p.certified) {
    const vx = nameX + Math.min(nameW, 340) + 10;
    const vy = 32;
    roundRectPath(ctx, vx, vy, 72, 22, 11);
    ctx.fillStyle = PALETTE.goldTint;
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = PALETTE.goldHairline;
    ctx.stroke();
    drawText(ctx, 'VERIFIED', vx + 12, vy + 15, { size: 11, bold: true, color: PALETTE.goldLight });
  }
  const locText = p.location?.length ? p.location.join(', ') : (p.countryCode || '').toUpperCase();
  const genderText = p.gender === 1 ? 'Male' : p.gender === 2 ? 'Female' : '';
  drawText(ctx, [`ID ${p.roleId} (${p.zoneId})`, p.level ? `Lv.${p.level}` : null, genderText, locText].filter(Boolean).join(' · '), nameX, 80, { size: 14, weight: 600, color: PALETTE.textSecondary, maxWidth: 730 });
  let sub2X = nameX;
  const sqTag = p.nameDisplay?.tag ?? p.squadTag;
  if (sqTag) {
    drawText(ctx, `[${sqTag}]`, sub2X, 104, { size: 13.5, bold: true, color: PALETTE.goldLight });
    sub2X += ctx.measureText(`[${sqTag}]`).width + 10;
  }
  if (p.nameDisplay?.title) {
    drawText(ctx, p.nameDisplay.title, sub2X, 104, { size: 13.5, bold: true, color: PALETTE.goldLight });
    sub2X += ctx.measureText(esc(p.nameDisplay.title)).width + 10;
  }
  drawText(ctx, [`Followers ${compact(p.followers)}`, `Likes ${compact(p.likes)}`, `Credit ${p.creditScore ?? 100}`].join(' · '), sub2X, 104, { size: 13, color: PALETTE.textMuted, maxWidth: 580 - (sub2X - nameX) });

  // lane mastery plate
  if (primaryStyle) {
    const lpX = 498;
    const lpY = 34;
    const lpW = 238;
    const lpH = 72;
    drawMattePanel(ctx, lpX, lpY, lpW, lpH, 12, {
      gradient: true,
      fillTop: 'rgba(48, 114, 228, 0.92)',
      fillBot: 'rgba(28, 70, 158, 0.96)',
      stroke: 'rgba(232, 244, 255, 0.86)',
      lineWidth: 1.6,
      topHighlight: true,
    });
    const laneIcon = laneIconUrl ? imgMap.get(laneIconUrl) : null;
    if (laneIcon) drawImageContain(ctx, laneIcon, lpX + 10, lpY + 12, 48, 48, 0.5, 0.5);
    const textStartX = lpX + 60;
    drawText(ctx, `${primaryStyle.title} Level ${primaryStyle.level}`, textStartX, lpY + 34, { size: 20, bold: true });
    drawText(ctx, `${primaryStyle.lane} · ${primaryStyle.points} pts`, textStartX, lpY + 56, { size: 13.5, weight: 600, color: PALETTE.goldLight });
  }

  // watermark
  if (watermark) {
    ctx.font = `bold 44px ${UI_FONT}`;
    const wmW = Math.min(ctx.measureText(watermark).width, 560);
    ctx.save();
    ctx.translate(W - 320, 102);
    ctx.rotate(-0.045);
    ctx.font = `bold 44px ${UI_FONT}`;
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.shadowColor = 'rgba(8, 22, 60, 0.8)';
    ctx.shadowBlur = 10;
    ctx.fillText(watermark, 0, 0);
    ctx.restore();
  }

  // 4. pilar kiri: Collector Tier + Rank Tertinggi
  const colX = PAD_X;
  const colY = 140;
  const colW = 300;
  const colH = 496;
  const colCx = colX + colW / 2;
  drawMattePanel(ctx, colX, colY, colW, colH, 16, {
    gradient: true,
    fillTop: 'rgba(32, 78, 168, 0.84)',
    fillBot: 'rgba(20, 52, 122, 0.90)',
    stroke: PALETTE.goldHairline,
    lineWidth: 1.3,
    topHighlight: true,
  });
  drawMattePanel(ctx, colX + 12, colY + 12, colW - 24, 260, 12, { fill: PALETTE.recessed, stroke: PALETTE.hairlineSoft });
  drawMattePanel(ctx, colX + 12, colY + 282, colW - 24, 202, 12, { fill: PALETTE.recessed, stroke: PALETTE.hairlineSoft });

  ctx.textAlign = 'center';
  drawText(ctx, 'COLLECTOR TIER', colCx, colY + 32, { size: 11, bold: true, color: PALETTE.gold });
  const collectorImg = tier?.emblemUrl ? imgMap.get(tier.emblemUrl) : null;
  if (collectorImg) drawImageContain(ctx, collectorImg, colCx - 77, colY + 39, 154, 154, 0.5, 0.5);
  const tierTitle = tier ? tier.nameId : `Collector Lv.${coll.level ?? '-'}`;
  let tierSize = 21;
  ctx.font = `bold ${tierSize}px ${UI_FONT}`;
  while (tierSize > 14 && ctx.measureText(esc(tierTitle)).width > colW - 24) {
    tierSize -= 0.5;
    ctx.font = `bold ${tierSize}px ${UI_FONT}`;
  }
  ctx.fillStyle = PALETTE.textPrimary;
  ctx.textAlign = 'center';
  ctx.fillText(esc(tierTitle), colCx, colY + 219);
  const ptsVal = coll.points ? num(coll.points) : '-';
  ctx.font = `bold 15.5px ${UI_FONT}`;
  const ptsText = `${ptsVal} pts`;
  const pillW = Math.min(colW - 56, Math.ceil(ctx.measureText(esc(ptsText)).width + 40));
  roundRectPath(ctx, colCx - pillW / 2, colY + 231, pillW, 29, 14.5);
  ctx.fillStyle = PALETTE.goldTint;
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.strokeStyle = PALETTE.goldHairline;
  ctx.stroke();
  drawText(ctx, ptsText, colCx, colY + 250.5, { size: 15.5, bold: true, color: PALETTE.goldLight, align: 'center' });

  drawText(ctx, 'RANK TERTINGGI', colCx, colY + 303, { size: 11, bold: true, color: PALETTE.gold });
  const rankImg = peakEmblemUrl ? imgMap.get(peakEmblemUrl) : null;
  if (rankImg) drawImageContain(ctx, rankImg, colCx - 43, colY + 310, 86, 86, 0.5, 0.5);
  if (peak?.stars) {
    const tierNameOnly = peak.name;
    const starText = String(peak.stars);
    ctx.font = `bold 18.5px ${UI_FONT}`;
    const gap1 = 8, starD = 14, gap2 = 5;
    const nameWidth = ctx.measureText(tierNameOnly).width;
    const starWidth = ctx.measureText(starText).width;
    const totalW = nameWidth + gap1 + starD + gap2 + starWidth;
    const startX = colCx - totalW / 2;
    ctx.textAlign = 'left';
    ctx.fillStyle = PALETTE.textPrimary;
    ctx.fillText(tierNameOnly, startX, colY + 422);
    drawStar(ctx, startX + nameWidth + gap1 + starD / 2, colY + 415.5, 7.2, 3.2, PALETTE.goldLight);
    ctx.fillStyle = PALETTE.goldLight;
    ctx.fillText(starText, startX + nameWidth + gap1 + starD + gap2, colY + 422);
    ctx.textAlign = 'center';
  } else {
    drawText(ctx, peak ? starName(peak) : '-', colCx, colY + 422, { size: 18.5, bold: true, maxWidth: colW - 40 });
  }
  drawText(ctx, `Saat Ini: ${p.rank ? starName(p.rank) : '-'}`, colCx, colY + 446, { size: 12.5, color: PALETTE.textSecondary, align: 'center' });
  {
    const regText = age ? `Daftar Est. ${age.dateIso}${age.isOg ? ' · OG <2019' : ''}` : `Collector Level ${coll.level ?? '-'}`;
    let rSize = 11.5;
    ctx.font = `600 ${rSize}px ${UI_FONT}`;
    while (rSize > 9 && ctx.measureText(esc(regText)).width > colW - 28) {
      rSize -= 0.5;
      ctx.font = `600 ${rSize}px ${UI_FONT}`;
    }
    ctx.fillStyle = PALETTE.textMuted;
    ctx.textAlign = 'center';
    ctx.fillText(esc(regText), colCx, colY + 468);
  }

  // 5. kolom tengah
  const midX = colX + colW + 16;
  const midW = 392;

  // Module A: spec 2x2
  const specY = 140;
  const specH = 164;
  drawMattePanel(ctx, midX, specY, midW, specH, 14, { topHighlight: true });
  const subPad = 10;
  const subGap = 8;
  const subW = Math.floor((midW - subPad * 2 - subGap) / 2);
  const subH = Math.floor((specH - subPad * 2 - subGap) / 2);
  const permCount = allSkins.length;
  const specCells = [
    { cx: midX + subPad, cy: specY + subPad, eyebrow: 'KOLEKSI SKIN', value: String(p.skinCount ?? permCount), unit: 'Skin', sub: `${permCount} Permanen` },
    { cx: midX + subPad + subW + subGap, cy: specY + subPad, eyebrow: 'KOLEKSI HERO', value: String(p.heroCount || '-'), unit: 'Hero', sub: `Total ${num(s.totalMatches ?? 0)} Match` },
    { cx: midX + subPad, cy: specY + subPad + subH + subGap, eyebrow: 'WIN RATE TOTAL', value: `${s.winRate ?? '-'}%`, unit: '', sub: `${num(s.totalMatches ?? 0)} Match` },
    { cx: midX + subPad + subW + subGap, cy: specY + subPad + subH + subGap, eyebrow: 'USIA AKUN (EST.)', value: age ? age.text : '-', unit: '', sub: age ? `${age.dateIso}${age.isOg ? ' · OG <2019' : ''}` : 'Tidak diketahui' },
  ];
  for (const cell of specCells) {
    drawMattePanel(ctx, cell.cx, cell.cy, subW, subH, 10, { fill: PALETTE.recessed, stroke: PALETTE.hairlineSoft });
    drawText(ctx, cell.eyebrow, cell.cx + 12, cell.cy + 18, { size: 10, bold: true, color: PALETTE.textMuted });
    let vSize = 21;
    ctx.font = `bold ${vSize}px ${UI_FONT}`;
    const vMax = subW - (cell.unit ? 52 : 20);
    while (vSize > 15 && ctx.measureText(esc(cell.value)).width > vMax) {
      vSize -= 0.5;
      ctx.font = `bold ${vSize}px ${UI_FONT}`;
    }
    ctx.fillStyle = PALETTE.textPrimary;
    ctx.textAlign = 'left';
    ctx.fillText(esc(cell.value), cell.cx + 12, cell.cy + 44);
    if (cell.unit) {
      const vw = Math.min(ctx.measureText(esc(cell.value)).width, subW - 52);
      drawText(ctx, cell.unit, cell.cx + 12 + vw + 5, cell.cy + 42, { size: 12, weight: 600, color: PALETTE.textMuted });
    }
    drawText(ctx, cell.sub, cell.cx + 12, cell.cy + 60, { size: 10.5, color: PALETTE.textMuted, maxWidth: subW - 22 });
  }

  // Module B: role stats
  const roleY = 316;
  const roleH = 162;
  drawMattePanel(ctx, midX, roleY, midW, roleH, 14, { topHighlight: true });
  const primaryRole = roleList.find((r) => r.isPrimary) || roleList[0];
  drawText(ctx, 'STATISTIK ROLE HERO', midX + 14, roleY + 22, { size: 10.5, bold: true, color: PALETTE.textMuted });
  drawText(ctx, primaryRole?.matches ? `Main: ${ROLE_SHORT[primaryRole.key]} (${primaryRole.sharePct}% Match)` : 'Match & WR per Role', midX + midW - 14, roleY + 22, { size: 11, weight: 600, color: PALETTE.goldLight, align: 'right' });
  const slotGap = 6;
  const slotPadX = 13;
  const slotW = Math.floor((midW - slotPadX * 2 - slotGap * 5) / 6);
  const slotH = 114;
  const slotTopY = roleY + 34;
  roleList.slice(0, 6).forEach((role, idx) => {
    const sx = midX + slotPadX + idx * (slotW + slotGap);
    const isTop = Boolean(role.isPrimary);
    drawMattePanel(ctx, sx, slotTopY, slotW, slotH, 10, {
      fill: isTop ? 'rgba(232, 190, 102, 0.11)' : PALETTE.subTile,
      stroke: isTop ? PALETTE.goldHairline : PALETTE.hairlineSoft,
    });
    const rImg = role.iconUrl ? imgMap.get(role.iconUrl) : null;
    if (rImg) drawImageContain(ctx, rImg, sx + (slotW - 38) / 2, slotTopY + 9, 38, 38, 0.5, 0.5);
    drawText(ctx, ROLE_SHORT[role.key] ?? role.key, sx + slotW / 2, slotTopY + 64, { size: 10.5, weight: 600, color: isTop ? PALETTE.goldLight : PALETTE.textSecondary, align: 'center' });
    drawText(ctx, role.matches ? compact(role.matches) : '-', sx + slotW / 2, slotTopY + 84, { size: 13, bold: true, color: role.matches ? PALETTE.textPrimary : PALETTE.textMuted, align: 'center' });
    drawText(ctx, role.matches ? `${role.winRate}%` : '-', sx + slotW / 2, slotTopY + 104, { size: 11.5, bold: true, color: role.matches ? wrColor(role.winRate) : PALETTE.textMuted, align: 'center' });
  });

  // Module C: seri langka & kolab
  const serY = 490;
  const serH = 146;
  drawMattePanel(ctx, midX, serY, midW, serH, 14);
  const collabTotal = badgeShowcase.length;
  drawText(ctx, 'SERI LANGKA & KOLABORASI', midX + 14, serY + 22, { size: 10.5, bold: true, color: PALETTE.textMuted });
  drawText(ctx, [q.legend ? `Legend ${q.legend}` : null, q.grand ? `Grand ${q.grand}` : null].filter(Boolean).join(' · ') || 'Koleksi Skin', midX + midW - 14, serY + 22, { size: 11, weight: 600, color: PALETTE.gold, align: 'right' });
  if (badgeShowcase.length) {
    const bTileTopY = serY + 34;
    const bTileH = 98;
    badgeShowcase.slice(0, 6).forEach((b, idx) => {
      const tx = midX + slotPadX + idx * (slotW + slotGap);
      drawMattePanel(ctx, tx, bTileTopY, slotW, bTileH, 10, {
        fill: PALETTE.subTile,
        stroke: b.isLegend ? 'rgba(232, 190, 102, 0.34)' : PALETTE.hairlineSoft,
      });
      const bImg = b.badgeUrl ? imgMap.get(b.badgeUrl) : null;
      if (bImg) drawImageContain(ctx, bImg, tx + 4, bTileTopY + 10, slotW - 8, 38, 0.5, 0.5);
      {
        const lbl = SHORT_SERIES[b.name] ?? b.name;
        let lSize = 9.5;
        ctx.font = `600 ${lSize}px ${UI_FONT}`;
        while (lSize > 6.5 && ctx.measureText(esc(lbl)).width > slotW - 4) {
          lSize -= 0.5;
          ctx.font = `600 ${lSize}px ${UI_FONT}`;
        }
        ctx.fillStyle = PALETTE.textSecondary;
        ctx.textAlign = 'center';
        ctx.fillText(esc(lbl), tx + slotW / 2, bTileTopY + 66);
      }
      drawText(ctx, `x${b.count}`, tx + slotW / 2, bTileTopY + 86, { size: 13.5, bold: true, color: PALETTE.goldLight, align: 'center' });
    });
  }

  // 6. top-8 hero kanan (3 atas + 5 bawah)
  const heroCardW = 155;
  const heroCardH = 192;
  const heroGap = 10;
  const rightEdge = W - PAD_X;
  const drawHeroCard = (hero, hx, hy, rankNum) => {
    const isTop3 = rankNum <= 3;
    drawMattePanel(ctx, hx, hy, heroCardW, heroCardH, 12, {
      gradient: true,
      fillTop: 'rgba(34, 82, 174, 0.84)',
      fillBot: 'rgba(20, 52, 122, 0.90)',
      stroke: isTop3 ? PALETTE.goldHairline : PALETTE.hairline,
      lineWidth: 1.1,
      topHighlight: true,
    });
    ctx.save();
    roundRectPath(ctx, hx + 8, hy + 8, 28, 18, 6);
    ctx.fillStyle = isTop3 ? PALETTE.goldTint : 'rgba(148, 178, 220, 0.14)';
    ctx.fill();
    ctx.strokeStyle = isTop3 ? PALETTE.goldHairline : 'rgba(148, 178, 220, 0.2)';
    ctx.lineWidth = 1;
    ctx.stroke();
    drawText(ctx, `#${rankNum}`, hx + 22, hy + 20.5, { size: 10.5, bold: true, color: isTop3 ? PALETTE.goldLight : PALETTE.textSecondary, align: 'center' });
    ctx.restore();

    const iconSize = 64;
    const ix = hx + (heroCardW - iconSize) / 2;
    const iy = hy + 13;
    const eqImg = hero.equippedUrl ? imgMap.get(hero.equippedUrl) : null;
    ctx.save();
    ctx.beginPath();
    ctx.arc(ix + iconSize / 2, iy + iconSize / 2, iconSize / 2, 0, Math.PI * 2);
    ctx.closePath();
    ctx.fillStyle = '#0d1e46';
    ctx.fill();
    ctx.clip();
    const heroIconImg = hero.heroIconUrl ? imgMap.get(hero.heroIconUrl) : null;
    if (eqImg) drawImageCover(ctx, eqImg, ix, iy, iconSize, iconSize, 0.5, 0.2);
    else if (heroIconImg) drawImageCover(ctx, heroIconImg, ix, iy, iconSize, iconSize, 0.5, 0.2);
    ctx.restore();
    ctx.beginPath();
    ctx.arc(ix + iconSize / 2, iy + iconSize / 2, iconSize / 2, 0, Math.PI * 2);
    ctx.lineWidth = isTop3 ? 2 : 1.5;
    ctx.strokeStyle = isTop3 ? PALETTE.gold : 'rgba(196, 224, 255, 0.36)';
    ctx.stroke();

    drawText(ctx, heroName(hero.heroId), hx + heroCardW / 2, hy + 96, { size: 15.5, bold: true, align: 'center', maxWidth: heroCardW - 14 });
    const eqName = SKINS[String(hero.skinId)]?.name;
    drawText(ctx, eqName ?? 'Default Skin', hx + heroCardW / 2, hy + 111, { size: 10, weight: 600, color: eqName ? PALETTE.goldLight : PALETTE.textMuted, align: 'center', maxWidth: heroCardW - 16 });

    const trayX = hx + 9;
    const trayY = hy + 120;
    const trayW = heroCardW - 18;
    const trayH = 62;
    drawMattePanel(ctx, trayX, trayY, trayW, trayH, 8, { fill: PALETTE.recessed, stroke: PALETTE.hairlineSoft });
    ctx.strokeStyle = PALETTE.hairlineSoft;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(trayX + 8, trayY + trayH / 2);
    ctx.lineTo(trayX + trayW - 8, trayY + trayH / 2);
    ctx.stroke();
    drawText(ctx, 'Match', trayX + 10, trayY + 21, { size: 11.5, color: PALETTE.textMuted });
    drawText(ctx, 'Win Rate', trayX + 10, trayY + 51, { size: 11.5, color: PALETTE.textMuted });
    drawText(ctx, num(hero.matches), trayX + trayW - 10, trayY + 21, { size: 12.5, bold: true, align: 'right' });
    drawText(ctx, `${hero.winRate}%`, trayX + trayW - 10, trayY + 51, { size: 12.5, bold: true, color: wrColor(hero.winRate), align: 'right' });
  };

  const topRow = topHeroes.slice(0, 3);
  const botRow = topHeroes.slice(3, 8);
  const topRowY = 242;
  const botRowY = 444;
  if (topRow.length) {
    const hdrLabel = `HERO FAVORIT  ·  TOP ${topHeroes.length}`;
    ctx.font = `bold 11.5px ${UI_FONT}`;
    const lblW = ctx.measureText(hdrLabel).width;
    const pillW = Math.ceil(lblW + 34);
    const pillH = 26;
    const pillX = rightEdge - pillW;
    const pillY = topRowY - pillH - 10;
    drawMattePanel(ctx, pillX, pillY, pillW, pillH, 8, { fill: 'rgba(22, 55, 128, 0.90)', stroke: PALETTE.goldHairline, lineWidth: 1.1 });
    ctx.beginPath();
    ctx.arc(pillX + 13, pillY + pillH / 2, 3.2, 0, Math.PI * 2);
    ctx.fillStyle = PALETTE.goldLight;
    ctx.fill();
    drawText(ctx, hdrLabel, pillX + 22, pillY + 17, { size: 11.5, bold: true });
  }
  const topStartX = rightEdge - (topRow.length * heroCardW + Math.max(0, topRow.length - 1) * heroGap);
  topRow.forEach((h, i) => drawHeroCard(h, topStartX + i * (heroCardW + heroGap), topRowY, i + 1));
  const botStartX = rightEdge - (botRow.length * heroCardW + Math.max(0, botRow.length - 1) * heroGap);
  botRow.forEach((h, i) => drawHeroCard(h, botStartX + i * (heroCardW + heroGap), botRowY, i + 4));

  // 7. section bar
  const secBarY = HEADER_H;
  const secBarH = 48;
  drawMattePanel(ctx, PAD_X, secBarY, innerW, secBarH, 11, {
    gradient: true,
    fillTop: 'rgba(32, 78, 168, 0.88)',
    fillBot: 'rgba(22, 55, 128, 0.92)',
    stroke: PALETTE.hairline,
    lineWidth: 1.1,
    topHighlight: true,
  });
  ctx.save();
  roundRectPath(ctx, PAD_X + 10, secBarY + 10, 4, secBarH - 20, 2);
  ctx.fillStyle = PALETTE.gold;
  ctx.fill();
  ctx.restore();
  const titleX = PAD_X + 24;
  drawText(ctx, 'KOLEKSI SKIN UNGGULAN', titleX, secBarY + 29, { size: 14.5, bold: true });
  const secTitleW = ctx.measureText('KOLEKSI SKIN UNGGULAN').width;
  const countPillText = `${displaySkins.length} / ${num(p.skinCount ?? permCount)} Permanen`;
  ctx.font = `600 12px ${UI_FONT}`;
  const countPillW = Math.ceil(ctx.measureText(countPillText).width + 20);
  drawMattePanel(ctx, titleX + secTitleW + 14, secBarY + 11, countPillW, 26, 7, { fill: PALETTE.recessed, stroke: PALETTE.goldHairline });
  drawText(ctx, countPillText, titleX + secTitleW + 14 + countPillW / 2, secBarY + 28.5, { size: 12, weight: 600, color: PALETTE.goldLight, align: 'center' });

  const tierChips = [
    { label: 'Legend', count: q.legend, dot: '#f8d778' },
    { label: 'Grand', count: q.grand, dot: '#c2a4ff' },
    { label: 'Exquisite', count: q.exquisite, dot: '#f2be63' },
    { label: 'Deluxe', count: q.deluxe, dot: '#78b4ff' },
    { label: 'Exceptional', count: q.exceptional, dot: '#64dfca' },
    { label: 'Common', count: q.common, dot: '#a3b9dc' },
  ].filter((t) => t.count > 0);
  const chipH = 28;
  const chipY = secBarY + 10;
  const chipGap = 8;
  const measuredChips = tierChips.map((t) => {
    ctx.font = `600 11.5px ${UI_FONT}`;
    const lw = ctx.measureText(t.label).width;
    ctx.font = `bold 12px ${UI_FONT}`;
    const cw = ctx.measureText(String(t.count)).width;
    return { ...t, lw, cw, w: Math.ceil(22 + lw + 7 + cw + 12) };
  });
  let chipCursorX = rightEdge - 12;
  for (let i = measuredChips.length - 1; i >= 0; i--) {
    const ch = measuredChips[i];
    chipCursorX -= ch.w;
    drawMattePanel(ctx, chipCursorX, chipY, ch.w, chipH, 7, { fill: PALETTE.recessed, stroke: PALETTE.hairlineSoft });
    ctx.beginPath();
    ctx.arc(chipCursorX + 12, chipY + chipH / 2, 3.2, 0, Math.PI * 2);
    ctx.fillStyle = ch.dot;
    ctx.fill();
    drawText(ctx, ch.label, chipCursorX + 21, chipY + 18, { size: 11.5, weight: 600, color: PALETTE.textSecondary });
    drawText(ctx, String(ch.count), chipCursorX + 21 + ch.lw + 7, chipY + 18, { size: 12, bold: true });
    chipCursorX -= chipGap;
  }

  // 8. grid skin
  displaySkins.forEach((sk, idx) => {
    const row = Math.floor(idx / cols);
    const col = idx % cols;
    const sx = PAD_X + col * (cardW + GAP_X);
    const sy = gridStartY + row * (cardH + GAP_Y);
    ctx.save();
    roundRectPath(ctx, sx, sy, cardW, cardH, 8);
    ctx.fillStyle = '#0a1632';
    ctx.fill();
    ctx.clip();
    const skImg = sk.imageUrl ? imgMap.get(sk.imageUrl) : null;
    if (skImg) drawImageCover(ctx, skImg, sx, sy, cardW, cardH, 0.5, 0.2);
    const capGrad = ctx.createLinearGradient(sx, sy + cardH * 0.62, sx, sy + cardH);
    capGrad.addColorStop(0, 'rgba(14, 34, 82, 0)');
    capGrad.addColorStop(0.55, 'rgba(14, 34, 82, 0.72)');
    capGrad.addColorStop(1, 'rgba(10, 26, 66, 0.92)');
    ctx.fillStyle = capGrad;
    ctx.fillRect(sx, sy + cardH * 0.62, cardW, cardH * 0.38);
    if (sk.badgeUrl) {
      const topShade = ctx.createLinearGradient(sx, sy, sx, sy + 40);
      topShade.addColorStop(0, 'rgba(12, 30, 74, 0.34)');
      topShade.addColorStop(1, 'rgba(12, 30, 74, 0)');
      ctx.fillStyle = topShade;
      ctx.fillRect(sx, sy, cardW, 40);
    }
    const bImg = sk.badgeUrl ? imgMap.get(sk.badgeUrl) : null;
    if (bImg) {
      ctx.save();
      ctx.shadowColor = 'rgba(0, 0, 0, 0.8)';
      ctx.shadowBlur = 5;
      drawImageContain(ctx, bImg, sx + cardW - 82, sy + 5, 76, 32, 1, 0);
      ctx.restore();
    } else if (sk.category && sk.category !== 'Basic') {
      ctx.save();
      ctx.font = `bold 10px ${UI_FONT}`;
      const lbl = esc(sk.category).toUpperCase().slice(0, 12);
      const pillW = Math.min(80, Math.max(36, ctx.measureText(lbl).width + 12));
      const pillX = sx + cardW - pillW - 6;
      const pillY = sy + 6;
      roundRectPath(ctx, pillX, pillY, pillW, 18, 5);
      ctx.fillStyle = 'rgba(14, 30, 68, 0.88)';
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = PALETTE.hairline;
      ctx.stroke();
      drawText(ctx, lbl, pillX + pillW / 2, pillY + 12.5, { size: 10, bold: true, align: 'center' });
      ctx.restore();
    }
    ctx.font = `bold 12px ${UI_FONT}`;
    const lines = wrapTwoLines(ctx, sk.name ?? `Skin #${sk.id}`, cardW - 12);
    if (lines.length === 2) {
      drawText(ctx, lines[0], sx + cardW / 2, sy + cardH - 34, { size: 12, bold: true, align: 'center', maxWidth: cardW - 12 });
      drawText(ctx, lines[1], sx + cardW / 2, sy + cardH - 21, { size: 12, bold: true, align: 'center', maxWidth: cardW - 12 });
    } else {
      drawText(ctx, lines[0] ?? '', sx + cardW / 2, sy + cardH - 22, { size: 12, bold: true, align: 'center', maxWidth: cardW - 12 });
    }
    drawText(ctx, heroName(sk.heroId), sx + cardW / 2, sy + cardH - 7, { size: 10.5, color: PALETTE.textSecondary, align: 'center', maxWidth: cardW - 12 });
    ctx.restore();

    const borderCfg = TIER_BORDERS[tierBorderKey(sk.quality)];
    const borderGrad = ctx.createLinearGradient(sx, sy, sx + cardW, sy + cardH);
    borderCfg.colors.forEach((c, i) => borderGrad.addColorStop(i / Math.max(1, borderCfg.colors.length - 1), c));
    roundRectPath(ctx, sx + 0.75, sy + 0.75, cardW - 1.5, cardH - 1.5, 8);
    ctx.lineWidth = borderCfg.width;
    ctx.strokeStyle = borderGrad;
    ctx.stroke();
  });

  // 9. footer
  const footY = H - FOOTER_H;
  ctx.fillStyle = '#14347a';
  ctx.fillRect(0, footY, W, FOOTER_H);
  ctx.strokeStyle = PALETTE.hairline;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, footY);
  ctx.lineTo(W, footY);
  ctx.stroke();
  const footLeft = `Menampilkan ${displaySkins.length} dari ${num(p.skinCount ?? permCount)} Skin Permanen${age ? `  ·  Daftar Est. ${age.dateIso} (${age.text})` : ''}`;
  drawText(ctx, footLeft, PAD_X, footY + 31, { size: 12.5, weight: 600, color: PALETTE.textMuted });
  const nowWib = new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 16).replace('T', ' ') + ' WIB';
  const timeSuffix = `  ·  ${nowWib}`;
  ctx.font = `500 12.5px ${UI_FONT}`;
  const timeW = ctx.measureText(timeSuffix).width;
  drawText(ctx, timeSuffix, rightEdge, footY + 31, { size: 12.5, color: PALETTE.textMuted, align: 'right' });
  drawText(ctx, watermark, rightEdge - timeW, footY + 31, { size: 13.5, bold: true, color: PALETTE.goldLight, align: 'right' });

  return { buffer: canvas.toBuffer('image/png'), width: W, height: H };
};

const profileNameMax = (certified) => (certified ? 260 : 340);

/** Cocokkan nama skin longgar: sama setelah buang non-huruf, atau beda 1 huruf (typo dex). */
const matchLooseName = (data, name) => {
  const norm = (x) => String(x).toLowerCase().replace(/[^a-z]/g, '');
  const target = norm(name);
  if (!target) return null;
  for (const [key, url] of Object.entries(data.byName ?? {})) {
    const k = norm(key);
    if (k === target) return url;
    // beda maksimal 1 karakter (typo ejaan dex)
    if (Math.abs(k.length - target.length) <= 1) {
      let diff = 0;
      const [a, b] = k.length <= target.length ? [k, target] : [target, k];
      let i = 0, j = 0;
      while (i < a.length && j < b.length) {
        if (a[i] === b[j]) { i++; j++; } else { diff++; j++; if (a.length === b.length) i++; }
        if (diff > 1) break;
      }
      diff += b.length - j + a.length - i;
      if (diff <= 1) return url;
    }
  }
  return null;
};

const wrapTwoLines = (ctx, text, maxW) => {
  const s = esc(text);
  if (ctx.measureText(s).width <= maxW) return [s];
  const words = s.split(' ');
  let line1 = '';
  for (const w of words) {
    const test = line1 ? `${line1} ${w}` : w;
    if (ctx.measureText(test).width > maxW && line1) break;
    line1 = test;
  }
  const rest = s.slice(line1.length).trim();
  return [line1, rest || ''];
};
