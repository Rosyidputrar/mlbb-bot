/**
 * Sumber artwork & metadata skin untuk poster.
 *
 * Sumber utama: Moonton GMS (daftar hero resmi) untuk nama/URL head hero,
 * mlbbdex.com untuk artwork per skin (images.skins[skinId]).
 * Semua hasil di-cache ke disk agar render berikutnya tidak fetch ulang.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const HEROES = require('../data/heroes.json');

const CACHE_DIR = path.join(process.cwd(), 'cache', 'poster');
const META_FILE = path.join(CACHE_DIR, 'hero-meta.json');
const IMG_DIR = path.join(CACHE_DIR, 'skin-img');
const HERO_IMG_DIR = path.join(CACHE_DIR, 'hero-img');
const CACHE_TTL_MS = 14 * 24 * 60 * 60 * 1000; // 14 hari
const HTTP_HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/135.0.0.0 Safari/537.36',
  Accept: 'application/json, text/plain, */*',
};
const MLBDEX_BASE = 'https://mlbbdex.com';
const GMS_HERO_LIST_URL =
  'https://api.gms.moontontech.com/api/gms/source/2669606/2756564';

const slugify = (name) =>
  String(name || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

const ensureDirs = () => {
  for (const d of [CACHE_DIR, IMG_DIR, HERO_IMG_DIR]) fs.mkdirSync(d, { recursive: true });
};

const readJsonSafe = (file) => {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
};

const fetchJson = async (url, timeoutMs = 12000) => {
  const res = await fetch(url, { headers: HTTP_HEADERS, signal: AbortSignal.timeout(timeoutMs) });
  if (!res.ok) throw new Error(`HTTP ${res.status} ${url}`);
  return res.json();
};

const downloadFile = async (url, dest, timeoutMs = 15000) => {
  if (fs.existsSync(dest) && fs.statSync(dest).size > 0) return dest;
  const res = await fetch(url, { headers: HTTP_HEADERS, signal: AbortSignal.timeout(timeoutMs) });
  if (!res.ok) throw new Error(`HTTP ${res.status} ${url}`);
  const buf = Buffer.from(await res.arrayBuffer());
  fs.writeFileSync(dest, buf);
  return dest;
};

/** Daftar hero → slug mlbbdex (cache 14 hari). */
export const getHeroSlugs = async () => {
  ensureDirs();
  const cached = readJsonSafe(META_FILE);
  if (cached?.updatedAt && Date.now() - cached.updatedAt < CACHE_TTL_MS && cached.slugs) {
    return cached.slugs;
  }
  const j = await fetchJson(GMS_HERO_LIST_URL, 20000).catch(() => null);
  const slugs = {};
  if (j?.data?.records) {
    for (const rec of j.data.records) {
      const heroId = Number(rec?.data?.hero_id);
      const name = rec?.data?.hero?.data?.name;
      if (heroId && name) slugs[heroId] = slugify(name);
    }
  }
  if (Object.keys(slugs).length >= 100) {
    fs.writeFileSync(META_FILE, JSON.stringify({ updatedAt: Date.now(), slugs }));
    return slugs;
  }
  // Fallback: slug dari nama hero lokal (tanpa GMS).
  for (const [id, name] of Object.entries(HEROES)) {
    if (!slugs[id]) slugs[id] = slugify(name);
  }
  return slugs;
};

/** Prefetch metadata skin semua hero (sekuensial, tahan 429). Return jumlah sukses baru. */
export const prefetchAllHeroSkins = async (heroIds, onProgress) => {
  ensureDirs();
  const slugs = await getHeroSlugs();
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  let fresh = 0;
  for (const id of heroIds) {
    const file = path.join(CACHE_DIR, `skins-${id}.json`);
    const cached = readJsonSafe(file);
    if (cached?.updatedAt && Date.now() - cached.updatedAt < CACHE_TTL_MS) continue;
    let done = false;
    for (let t = 0; t < 4 && !done; t++) {
      try {
        const res = await fetch(`${MLBDEX_BASE}/api/v1/heroes/${encodeURIComponent(slugs[id] ?? '')}`, {
          headers: HTTP_HEADERS,
          signal: AbortSignal.timeout(15000),
        });
        if (res.status === 429) {
          await sleep(20000);
          continue;
        }
        const j = await res.json().catch(() => null);
        const dexSkins = j?.data?.skins || [];
        const dexImages = j?.data?.images?.skins || {};
        if (dexSkins.length) {
          const images = {};
          const names = {};
          const byName = {};
          for (const s2 of dexSkins) {
            const pid = dexIdToProtocol(s2.id, Number(id));
            const rel = dexImages[String(s2.id)] || dexImages[s2.id];
            if (!rel) continue;
            const url = rel.startsWith('http') ? rel : `${MLBDEX_BASE}${rel.startsWith('/') ? '' : '/'}${rel}`;
            images[pid] = url;
            if (s2.name) {
              names[pid] = s2.name;
              const lower = s2.name.toLowerCase();
              byName[lower] = url;
              byName[lower.replace(/\s+/g, '')] = url;
            }
          }
          if (Object.keys(images).length) {
            fs.writeFileSync(file, JSON.stringify({ updatedAt: Date.now(), images, names, byName }));
            fresh++;
          }
        }
        done = true;
        await sleep(900);
      } catch {
        await sleep(6000);
      }
    }
    onProgress?.(`meta hero ${id}`);
  }
  return fresh;
};

/** URL ikon hero (wajah default) dari mlbbdex. */
export const heroIconUrl = async (heroId) => {
  const slugs = await getHeroSlugs();
  const slug = slugs[heroId];
  if (!slug) return null;
  return `${MLBDEX_BASE}/visuels/heros/${slug}/icone.webp`;
};

/** Metadata skin per hero dari mlbbdex: { skinId: urlArtwork, names: {skinId: nama} }.
 * Skema ID mlbbdex berbeda: "011" = idx 11, "100110" = hero 001 idx 10.
 * Protokol: skinId = heroId*100 + idx (hero 10 idx 9 -> 1109).
 */
const dexIdToProtocol = (raw, heroId) => {
  const s = String(raw);
  // Skema dex: "561" = hero56 skin1 (digit terakhir = idx utk idx 0-9);
  // "105610" = '10'+hero'56'+idx'10' -> utk idx>=10 (skin baru). Rumus idx:
  if (/^\d{3}$/.test(s)) return String(1000 + heroId * 10 + Number(s.slice(2))); // 561,hero56 -> 1561
  if (/^\d{4}$/.test(s) && heroId >= 100) return String(1000 + heroId * 10 + Number(s.slice(3))); // hero 105 idx6: '1056' -> 2056
  if (/^\d{6}$/.test(s)) return `dex:${s}`; // skin idx>=10: tidak bisa dipetakan via ID, cocokkan lewat nama
  return s;
};

export const getHeroSkinImages = async (heroId) => {
  ensureDirs();
  const slugs = await getHeroSlugs();
  const slug = slugs[heroId];
  if (!slug) return null;
  const file = path.join(CACHE_DIR, `skins-${heroId}.json`);
  const cached = readJsonSafe(file);
  if (cached?.updatedAt && Date.now() - cached.updatedAt < CACHE_TTL_MS) {
    return { images: cached.images, names: cached.names ?? {}, byName: cached.byName ?? {} };
  }
  const j = await fetchJson(`${MLBDEX_BASE}/api/v1/heroes/${encodeURIComponent(slug)}`, 15000).catch(() => null);
  const dexSkins = j?.data?.skins || [];
  const dexImages = j?.data?.images?.skins || {};
  if (dexSkins.length) {
    const images = {};
    const names = {};
    const byName = {};
    for (const s2 of dexSkins) {
      const pid = dexIdToProtocol(s2.id, heroId);
      const rel = dexImages[String(s2.id)] || dexImages[s2.id];
      if (!rel) continue;
      const url = rel.startsWith('http') ? rel : `${MLBDEX_BASE}${rel.startsWith('/') ? '' : '/'}${rel}`;
      images[pid] = url;
      if (s2.name) {
        names[pid] = s2.name;
        const lower = s2.name.toLowerCase();
        byName[lower] = url;
        // key dinormalisasi (huruf saja) agar 'stellar briliance' ≈ 'stellar brilliance' tetap susah;
        // tapi typo 1 huruf ditangani key tanpa vokal ganda: simpan juga versi tanpa spasi
        byName[lower.replace(/\s+/g, '')] = url;
      }
    }
    if (Object.keys(images).length) {
      fs.writeFileSync(file, JSON.stringify({ updatedAt: Date.now(), images, names, byName }));
      return { images, names, byName };
    }
  }
  return cached?.images
    ? { images: cached.images, names: cached.names ?? {}, byName: cached.byName ?? {} }
    : null;
};

/** Unduh gambar skin ke cache; return path lokal atau null. */
export const fetchSkinImage = async (url) => {
  if (!url) return null;
  ensureDirs();
  const name = url.split('/').pop().replace(/[^a-zA-Z0-9._-]/g, '_');
  const dest = path.join(IMG_DIR, name);
  try {
    await downloadFile(url, dest);
    return dest;
  } catch {
    return null;
  }
};

/** Unduh avatar hero (head) ke cache; return path lokal atau null. */
export const fetchHeroImage = async (url) => {
  if (!url) return null;
  ensureDirs();
  const name = url.split('/').pop().replace(/[^a-zA-Z0-9._-]/g, '_');
  const dest = path.join(HERO_IMG_DIR, name);
  try {
    await downloadFile(url, dest);
    return dest;
  } catch {
    return null;
  }
};

/** Avatar hero via protokol: profile.heroes[].skinId → head hero (dari GMS hero list). */
export const getHeroHeadUrls = async () => {
  ensureDirs();
  const cached = readJsonSafe(META_FILE);
  if (cached?.updatedAt && Date.now() - cached.updatedAt < CACHE_TTL_MS && cached.heads) {
    return cached.heads;
  }
  const res = await fetch(GMS_HERO_LIST_URL, {
    method: 'POST',
    headers: { ...HTTP_HEADERS, 'Content-Type': 'application/json', 'x-appid': '2669606', 'x-lang': 'en' },
    body: JSON.stringify({
      pageSize: 250,
      pageIndex: 1,
      sorts: [{ data: { field: 'hero_id', order: 'asc' }, type: 'sequence' }],
      fields: ['hero_id', 'hero.data.name', 'hero.data.head'],
    }),
    signal: AbortSignal.timeout(20000),
  }).catch(() => null);
  const j = res && res.ok ? await res.json().catch(() => null) : null;
  const heads = {};
  if (j?.data?.records) {
    for (const rec of j.data.records) {
      const heroId = Number(rec?.data?.hero_id);
      const head = rec?.data?.hero?.data?.head;
      if (heroId && head) heads[heroId] = head;
    }
  }
  if (Object.keys(heads).length >= 100) {
    const meta = cached || {};
    fs.writeFileSync(
      META_FILE,
      JSON.stringify({ updatedAt: Date.now(), slugs: meta.slugs ?? null, heads }),
    );
    return heads;
  }
  return cached?.heads ?? null;
};

/** Batas ukuran cache: hapus file terlama bila melebihi quota. */
export const pruneCache = (maxBytes = 800 * 1024 * 1024) => {
  const total = (dir) => {
    let sum = 0;
    for (const f of fs.readdirSync(dir)) {
      try {
        sum += fs.statSync(path.join(dir, f)).size;
      } catch {}
    }
    return sum;
  };
  for (const dir of [IMG_DIR, HERO_IMG_DIR]) {
    if (!fs.existsSync(dir)) continue;
    let size = total(dir);
    if (size <= maxBytes) continue;
    const files = fs
      .readdirSync(dir)
      .map((f) => path.join(dir, f))
      .map((f) => ({ f, t: fs.statSync(f).mtimeMs }))
      .sort((a, b) => a.t - b.t);
    for (const { f } of files) {
      if (size <= maxBytes) break;
      try {
        size -= fs.statSync(f).size;
        fs.unlinkSync(f);
      } catch {}
    }
  }
};
