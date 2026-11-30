import { createRequire } from 'node:module';
import { modeName, legacySkinLabel, legacySkinInfo, starName, LANE_SHORT } from './labels.mjs';

// Re-export agar renderer lain punya satu pintu import.
export { starName };
import { rankOf } from '../../mlbb.mjs';

const require = createRequire(import.meta.url);
const HEROES = require('../data/heroes.json');
const SKINS = require('../data/skins.json');

/** Ambil record skin dari katalog CSV (null bila tidak ada). */
const skinRecordOf = (skinId) => SKINS[String(skinId)] ?? null;

export const esc = (value) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

export const num = (value) => Number(value ?? 0).toLocaleString('id-ID');

export const heroName = (heroId) => HEROES[String(heroId)] ?? `Hero #${heroId}`;

/** Nama skin ringkas "Hero — Skin" atau label skin baru; null bila tak dikenal. */
export const skinLabel = (skinId) => {
  const id = Number(skinId);
  if (!Number.isSafeInteger(id) || id <= 0) return null;
  const rec = skinRecordOf(id);
  if (rec) return `${heroName(rec.heroId)} — ${rec.name}`;
  return legacySkinLabel(id);
};

/** Nama skin saja (tanpa nama hero). */
export const skinOnlyName = (skinId) => {
  const id = Number(skinId);
  if (!Number.isSafeInteger(id) || id <= 0) return null;
  const rec = skinRecordOf(id);
  if (rec) return rec.name;
  const legacy = legacySkinInfo(id);
  return legacy ? `skin #${legacy.index} (baru)` : null;
};

export const skinName = (skinId) => skinLabel(skinId) ?? `Skin #${skinId}`;

export const skinCategory = (skinId) => skinRecordOf(skinId)?.category ?? 'Tidak diketahui';

/** Semua skin terurut: [{ id, name, heroId, category }]. */
export const allSkins = () =>
  Object.entries(SKINS)
    .map(([id, s]) => ({ id: Number(id), name: s.name, heroId: s.heroId, category: s.category }))
    .sort((a, b) => a.id - b.id);

/** Nama kategori unik, terurut alfabet. */
export const skinCategories = () => [...new Set(allSkins().map((s) => s.category))].sort((a, b) => a.localeCompare(b));

/** Kategori + jumlah skin, terurut dari yang terbanyak. */
export const skinCategoryStats = () => {
  const counts = new Map();
  for (const s of allSkins()) counts.set(s.category, (counts.get(s.category) ?? 0) + 1);
  return [...counts.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
};

/** Kategori + jumlah untuk sekumpulan ID skin tertentu (mis. milik player). */
export const categoryStatsOf = (skinIds) => {
  const counts = new Map();
  for (const id of skinIds ?? []) {
    const s = SKINS[String(id)];
    if (!s) continue;
    counts.set(s.category, (counts.get(s.category) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
};

/** Skin milik player yang termasuk satu kategori. */
export const playerSkinsOfCategory = (skinIds, category) => {
  const c = String(category ?? '').trim().toLowerCase();
  return (skinIds ?? [])
    .map((id) => ({ id: Number(id), ...SKINS[String(id)] }))
    .filter((s) => s.category && s.category.toLowerCase() === c)
    .map((s) => ({ id: s.id, name: s.name, heroId: s.heroId, category: s.category }));
};

/** Cari skin berdasarkan nama (case-insensitive, substring). */
export const searchSkinsByName = (query) => {
  const q = String(query ?? '').trim().toLowerCase();
  if (!q) return [];
  return allSkins().filter((s) => s.name.toLowerCase().includes(q));
};

/** Skin milik satu hero (heroId angka). */
export const skinsOfHero = (heroId) => allSkins().filter((s) => s.heroId === Number(heroId));

/** Skin dalam satu kategori (case-insensitive exact). */
export const skinsOfCategory = (category) => {
  const c = String(category ?? '').trim().toLowerCase();
  return allSkins().filter((s) => s.category.toLowerCase() === c);
};

/** Cari heroId dari nama hero (exact → startsWith → includes). */
export const findHeroId = (query) => {
  const q = String(query ?? '').trim().toLowerCase();
  if (!q) return null;
  const entries = Object.entries(HEROES).map(([id, name]) => ({ id: Number(id), name }));
  return (
    entries.find((h) => h.name.toLowerCase() === q)?.id ??
    entries.find((h) => h.name.toLowerCase().startsWith(q))?.id ??
    entries.find((h) => h.name.toLowerCase().includes(q))?.id ??
    null
  );
};

/** Halaman menu kategori: 9 per halaman, urut jumlah terbanyak. */
export const renderCategoryMenuPage = (stats, offset = 0, { title = 'Kategori Skin' } = {}) => {
  const perPage = 9;
  const page = stats.slice(offset, offset + perPage);
  const lines = [];
  lines.push(`🏷️ <b>${esc(title)} (${offset + 1}–${offset + page.length} dari ${stats.length})</b>`);
  lines.push('');
  lines.push('<i>Pilih kategori lewat tombol di bawah.</i>');
  lines.push('');
  lines.push(page.map((c) => `${esc(c.name)} · ${c.count}`).join('\n'));
  return paginate(lines.join('\n'));
};

/** Render daftar skin hasil pencarian/kategori/hero (tanpa profil player). */
export const renderSkinListPage = (title, list, offset = 0) => {
  if (!list.length) return paginate([`⚠️ ${esc(title)}: tidak ada hasil.`]);
  offset = clampOffset(offset, list.length, 10);
  const page = list.slice(offset, offset + 10);
  const lines = [];
  lines.push(`🎨 <b>${esc(title)} (${offset + 1}–${offset + page.length} dari ${list.length})</b>`);
  lines.push('');
  for (const s of page) {
    lines.push(`${esc(heroName(s.heroId))} — ${esc(s.name)} · ${esc(s.category)}`);
  }
  return paginate(lines.join('\n'));
};

export const relativeTime = (epochSeconds) => {
  const seconds = Number(epochSeconds);
  if (!Number.isFinite(seconds) || seconds <= 0) return null;
  const diff = Date.now() / 1000 - seconds;
  if (diff < 60) return 'baru saja';
  if (diff < 3600) return `${Math.floor(diff / 60)} menit lalu`;
  if (diff < 86400) return `${Math.floor(diff / 3600)} jam lalu`;
  if (diff < 86400 * 30) return `${Math.floor(diff / 86400)} hari lalu`;
  return new Date(seconds * 1000).toLocaleDateString('id-ID');
};

export const winLossIcon = (match) => (match?.detail?.camp && match?.winCamp === match.detail.camp ? '✅' : '❌');

export const stripColor = (text) => String(text ?? '').replace(/\[\w{6}\]/g, '');

const truncate = (text, max = 40) => {
  const value = stripColor(text);
  return value.length > max ? `${value.slice(0, max - 1)}…` : value;
};

/**
 * Jaga offset tetap menunjuk halaman yang ada.
 * Offset yang lewat batas (mis. 10 untuk 10 data dengan 5 per halaman)
 * dikoreksi ke halaman terakhir, supaya tidak muncul "11–10 dari 10".
 */
export const clampOffset = (offset, total, perPage) => {
  const value = Number(offset);
  if (!Number.isFinite(value) || value <= 0) return 0;
  if (total <= 0) return 0;
  const lastStart = Math.floor((total - 1) / perPage) * perPage;
  return Math.min(Math.floor(value / perPage) * perPage, lastStart);
};

const PAGE_MAX = 3800;

const paginate = (html) => {
  if (html.length <= PAGE_MAX) return [html];
  const pages = [];
  let rest = html;
  let index = 1;
  while (rest.length > 0) {
    let slice = rest.slice(0, PAGE_MAX);
    const lastBreak = slice.lastIndexOf('\n');
    if (lastBreak > PAGE_MAX * 0.6) slice = slice.slice(0, lastBreak);
    rest = rest.slice(slice.length);
    index += 1;
    pages.push(slice);
  }
  return pages.map((page, i) => `${page}\n<i>(${i + 1}/${pages.length})</i>`);
};

/** Kartu /stalk — halaman utama. */
export const renderStalkCard = (data) => {
  const { profile, stats } = data;
  const lines = [];
  const nd = profile?.nameDisplay;
  if (nd?.tag) lines.push(`🛡️ <b>${esc(nd.tag)}</b>`);
  lines.push(`👤 <b>${esc(profile?.name ?? 'Tidak diketahui')}</b>`);
  lines.push(`   Level ${profile?.level ?? '?'} · ID <code>${data.roleId} (${data.zoneId})</code>`);

  if (profile) {
    const rank = profile.rank?.fullName ? `🏅 ${esc(starName(profile.rank))}` : '🏅 Unranked';
    const peak = profile.peakRank?.fullName;
    const peakTxt = profile.peakRank ? starName(profile.peakRank) : null;
    lines.push(`${rank}${peakTxt && peakTxt !== profile.rank?.fullName ? ` · tertinggi ${esc(peakTxt)}` : ''}`);
    if (profile.signature) lines.push(`📝 "${esc(truncate(profile.signature))}"`);
    const badges = [];
    if (profile.creditScore) badges.push(`💯 Credit ${profile.creditScore}`);
    if (profile.certified) badges.push('✅ verified');
    if (nd?.title) badges.push(`🏷️ ${esc(nd.title)}`);
    if (badges.length) lines.push(badges.join(' · '));
    const meta = [];
    if (Array.isArray(profile.location) && profile.location.filter(Boolean).length) {
      meta.push(`🌏 ${esc(profile.location.filter(Boolean).join(', '))}`);
    } else if (profile.countryCode) {
      meta.push(`🌏 ${esc(profile.countryCode)}`);
    }
    const lastLogin = relativeTime(profile.lastLogin);
    if (lastLogin) meta.push(`online ${lastLogin}`);
    if (meta.length) lines.push(meta.join(' · '));
  }

  lines.push('');
  if (stats) {
    lines.push('📊 <b>KARIER</b>');
    lines.push(
      `   ${num(stats.totalMatches)} match · WR ${String(stats.winRate ?? 0).replace('.', ',')}% · 🏆 ${num(stats.mvp)} MVP`,
    );
    if (stats.avg) {
      lines.push(
        `   Avg KDA ${String(stats.avg.kda ?? 0).replace('.', ',')} · damage ${num(stats.avg.damage)} · gold ${num(stats.avg.money)}`,
      );
    }
    const kills = stats.kills ?? {};
    if (kills.penta || kills.quadra || kills.triple || kills.double) {
      lines.push(
        `   🔪 ${kills.double ?? 0}× double · ${kills.triple ?? 0}× triple · ${kills.quadra ?? 0}× quadra · ${kills.penta ?? 0}× penta`,
      );
    }
  }

  if (profile) {
    lines.push('');
    const social = [];
    if (profile.likes) social.push(`👍 ${num(profile.likes)} like`);
    if (profile.battleLikes) social.push(`⚔️ ${num(profile.battleLikes)} battle like`);
    if (profile.following) social.push(`${num(profile.following)} following`);
    if (profile.followers) social.push(`${num(profile.followers)} followers`);
    if (social.length) lines.push(social.join(' · '));

    const visitors = (profile.visitors ?? []).filter((v) => v && v.roleId);
    if (profile.watcherNum || visitors.length) {
      // watcherNum = total pengunjung; server hanya mengirim sebagian detailnya.
      const total = num(profile.watcherNum ?? visitors.length);
      const shown = visitors.length
        ? ` · ${visitors.length} terakhir`
        : '';
      lines.push(`👀 ${total} pengunjung${shown}`);
      for (const v of visitors.slice(0, 3)) {
        lines.push(`   Lv${v.level ?? '?'} · <code>${esc(v.roleId)} (${esc(v.zoneId)})</code>`);
      }
    }
    if (profile.collection) {
      const c = profile.collection;
      lines.push(`💎 Kolektor Lv ${c.level ?? 0} · ${num(c.points)} pts`);
      const q = Object.entries(c.qualities ?? {}).map(([k, v]) => `${k} ${v}`).join(' · ');
      if (q) lines.push(`   ${q}`);
      const prog = [];
      if (c.maxedQualities) prog.push(`${c.maxedQualities} max`);
      if (c.nextLevelPoints > c.points) prog.push(`kurang ${num(c.nextLevelPoints - c.points)} pts ke Lv ${(c.level ?? 0) + 1}`);
      if (prog.length) lines.push(`   ${prog.join(' · ')}`);
    }
    lines.push(`🦸 ${profile.heroCount ?? 0} hero · 🎨 ${profile.skinCount ?? 0} skin`);

    const lm = profile.laneMastery;
    if (lm?.primary) {
      const rest = lm.styles
        .slice(1, 4)
        .map((x) => `${LANE_SHORT[x.id] ?? x.lane.replace(' Lane', '')} Lv${x.level}`)
        .join(' · ');
      lines.push(`🧭 ${esc(lm.primary.lane)} Lv${lm.primary.level} (${esc(lm.primary.title)})${rest ? ` · ${esc(rest)}` : ''}`);
    }

    const aff = (profile.affinity ?? []).filter((a) => a && a.name);
    if (aff.length) {
      const rel = { partner: '❤️', sibling: '👥' };
      const list = aff
        .slice(0, 3)
        .map((a) => `${rel[a.relation] ?? '·'} ${esc(stripColor(a.name))} (Lv${a.level ?? '?'})`)
        .join(' · ');
      lines.push(list);
    }
  }

  const matches = stats?.matches ?? [];
  if (matches.length) {
    lines.push('');
    lines.push('⚔️ <b>10 MATCH TERAKHIR</b>');
    for (const match of matches.slice(0, 5)) {
      const d = match.detail ?? {};
      const time = relativeTime(match.time);
      lines.push(
        ` ${winLossIcon(match)} ${esc(heroName(d.heroId))}  ${d.kills ?? 0}/${d.deaths ?? 0}/${d.assists ?? 0}` +
          (time ? `  <i>${time}</i>` : ''),
      );
    }
    if (matches.length > 5) lines.push(` <i>… ${matches.length - 5} match lagi via tombol di bawah</i>`);
  }

  if (data.errors && Object.keys(data.errors).length) {
    lines.push('');
    lines.push(`⚠️ <i>sebagian data gagal: ${esc(Object.keys(data.errors).join(', '))}</i>`);
  }

  return paginate(lines.join('\n'));
};

/** Halaman statistik detail (/stats atau tombol). */
export const renderStatsPage = (data) => {
  const stats = data.stats;
  if (!stats) return paginate(['⚠️ Data statistik tidak tersedia untuk player ini.']);
  const lines = [];
  lines.push(`📊 <b>Statistik — ${esc(stats.name ?? data.roleId)}</b>`);
  lines.push('');
  lines.push(
    `Total: ${num(stats.totalMatches)} match · menang ${num(stats.wins)} · kalah ${num(stats.losses)} · WR ${String(stats.winRate).replace('.', ',')}%`,
  );
  lines.push(`MVP 🏆 ${num(stats.mvp)} · MVP kalah ${num(stats.loseMvp ?? 0)}`);
  lines.push(`Minggu ini: ${num(stats.weekMatches ?? 0)} match · skor ${num(stats.weekScore ?? 0)}`);

  const extra = [];
  if (stats.seasonMaxRankId) extra.push(`🏅 Rank musim: ${esc(starName(rankOf(stats.seasonMaxRankId)))}`);
  if (stats.reputation) extra.push(`⭐ Reputasi ${num(stats.reputation)}`);
  const mcl = data.profile?.mcl;
  if (mcl?.weekly?.length) {
    extra.push(`🎮 MCL minggu ${mcl.weekly.join('/')} · musim ${(mcl.season ?? []).join('/')}`);
  }
  if (extra.length) lines.push(extra.join(' · '));
  if (stats.avg) {
    const a = stats.avg;
    lines.push('');
    lines.push('<b>Rata-rata per match:</b>');
    lines.push(`   KDA ${String(a.kda).replace('.', ',')} · kill participation ${String(a.join).replace('.', ',')}%`);
    lines.push(`   Damage ${num(a.damage)} · diterima ${num(a.taken)} · gold ${num(a.money)} · tower ${num(a.tower)}`);
  }

  const byType = stats.byType ?? {};
  const types = Object.keys(byType);
  if (types.length) {
    lines.push('');
    lines.push('<b>Per mode:</b>');
    for (const type of types.slice(0, 12)) {
      const t = byType[type];
      const wr = t.matches > 0 ? ((t.wins / t.matches) * 100).toFixed(1).replace('.', ',') : '0';
      lines.push(`   ${esc(modeName(type))}: ${num(t.matches)} match · WR ${wr}% · MVP ${t.mvp}`);
    }
  }

  return paginate(lines.join('\n'));
};

/** Halaman heroes, dengan pagination offset. */
export const renderHeroesPage = (data, offset = 0) => {
  const heroes = data.stats?.heroes ?? [];
  if (!heroes.length) return paginate(['⚠️ Data hero tidak tersedia.']);
  const sorted = [...heroes].sort((a, b) => b.matches - a.matches);
  offset = clampOffset(offset, sorted.length, 10);
  const page = sorted.slice(offset, offset + 10);
  const lines = [];
  lines.push(`🦸 <b>Hero (${offset + 1}–${offset + page.length} dari ${sorted.length})</b>`);
  lines.push('');
  for (const hero of page) {
    const wr = hero.matches > 0 ? ((hero.wins / hero.matches) * 100).toFixed(1).replace('.', ',') : '0';
    const skin = skinOnlyName(hero.skinId);
    lines.push(
      `${esc(heroName(hero.heroId))} — ${num(hero.matches)} match · WR ${wr}%` + (skin ? ` · 🎨 ${esc(skin)}` : ''),
    );
  }
  return paginate(lines.join('\n'));
};

/** Halaman semua match terakhir, dengan pagination offset. */
export const renderMatchesPage = (data, offset = 0) => {
  const matches = data.stats?.matches ?? [];
  if (!matches.length) return paginate(['⚠️ Riwayat match tidak tersedia.']);
  offset = clampOffset(offset, matches.length, 5);
  const page = matches.slice(offset, offset + 5);
  const lines = [];
  lines.push(`⚔️ <b>Match terakhir (${offset + 1}–${offset + page.length} dari ${matches.length})</b>`);
  lines.push('');
  for (const match of page) {
    const d = match.detail ?? {};
    const time = relativeTime(match.time);
    lines.push(
      `${winLossIcon(match)} <b>${esc(heroName(d.heroId))}</b> — ${d.kills ?? 0}/${d.deaths ?? 0}/${d.assists ?? 0}` +
        (time ? `  <i>${time}</i>` : ''),
    );
    lines.push(
      `   ${esc(modeName(match.pvpType))} · damage hero ${num(d.heroDamage)} · tower ${num(d.towerDamage)} · gold ${num(d.money)} · durasi ${Math.floor((match.duration ?? 0) / 60)}m${(match.duration ?? 0) % 60}s`,
    );
    const depth = [];
    if (d.maxKillNoDeath) depth.push(`🔥 kill beruntun ${d.maxKillNoDeath}`);
    if (d.monsters) depth.push(`🐢 ${d.monsters} monster`);
    const itemCount = (d.equipment ?? []).filter((x) => x).length;
    if (itemCount) depth.push(`🎒 ${itemCount} item`);
    if (depth.length) lines.push(`   ${depth.join(' · ')}`);
  }
  return paginate(lines.join('\n'));
};

/** Halaman perbandingan 2 player berdampingan. */
export const renderComparePage = (a, b) => {
  const pa = a.profile ?? {};
  const pb = b.profile ?? {};
  const sa = a.stats ?? {};
  const sb = b.stats ?? {};

  const row = (label, va, vb, better = null) => {
    const na = Number(String(va).replace(/[^\d.-]/g, ''));
    const nb = Number(String(vb).replace(/[^\d.-]/g, ''));
    let markA = '';
    let markB = '';
    if (better && Number.isFinite(na) && Number.isFinite(nb) && na !== nb) {
      const aWins = better === 'low' ? na < nb : na > nb;
      markA = aWins ? ' 👑' : '';
      markB = aWins ? '' : ' 👑';
    }
    return `${label}\n  A: <b>${esc(va)}</b>${markA}\n  B: <b>${esc(vb)}</b>${markB}`;
  };

  const lines = [];
  lines.push('⚖️ <b>PERBANDINGAN</b>');
  lines.push(`A 👤 <b>${esc(pa.name ?? '?')}</b> · ${a.roleId} (${a.zoneId})`);
  lines.push(`B 👤 <b>${esc(pb.name ?? '?')}</b> · ${b.roleId} (${b.zoneId})`);
  lines.push('');
  lines.push(row('🏅 Rank', pa.rank?.fullName ?? 'Unranked', pb.rank?.fullName ?? 'Unranked'));
  lines.push(row('⭐ Rank tertinggi', pa.peakRank?.fullName ?? '-', pb.peakRank?.fullName ?? '-'));
  lines.push(row('⭐ Level akun', pa.level ?? 0, pb.level ?? 0));
  lines.push(row('⚔️ Total match', num(sa.totalMatches ?? 0), num(sb.totalMatches ?? 0)));
  lines.push(row('🎯 Win rate', `${String(sa.winRate ?? 0).replace('.', ',')}%`, `${String(sb.winRate ?? 0).replace('.', ',')}%`));
  lines.push(row('🏆 MVP', num(sa.mvp ?? 0), num(sb.mvp ?? 0)));
  lines.push(row('🔪 KDA rata-rata', String(sa.avg?.kda ?? 0).replace('.', ','), String(sb.avg?.kda ?? 0).replace('.', ',')));
  lines.push(row('💯 Credit score', pa.creditScore ?? '-', pb.creditScore ?? '-'));
  lines.push(row('👍 Likes', num(pa.likes ?? 0), num(pb.likes ?? 0)));
  lines.push(row('🦸 Hero', pa.heroCount ?? 0, pb.heroCount ?? 0));
  lines.push(row('🎨 Skin', pa.skinCount ?? 0, pb.skinCount ?? 0));
  lines.push(row('💎 Kolektor', `Lv ${pa.collection?.level ?? 0}`, `Lv ${pb.collection?.level ?? 0}`));
  lines.push('');
  lines.push('<i>👑 = lebih unggul</i>');

  return paginate(lines.join('\n'));
};

/** Kartu ringkas untuk inline mode (@bot id zone). */
export const renderInlineCard = (data) => {
  const { profile, stats } = data;
  const lines = [];
  lines.push(`👤 <b>${esc(profile?.name ?? 'Tidak diketahui')}</b> · Lv ${profile?.level ?? '?'}`);
  lines.push(`ID <code>${data.roleId} (${data.zoneId})</code>`);
  if (profile?.rank?.fullName) lines.push(`🏅 ${esc(profile.rank.fullName)}`);
  if (stats) {
    lines.push(`📊 ${num(stats.totalMatches)} match · WR ${String(stats.winRate ?? 0).replace('.', ',')}% · 🏆 ${num(stats.mvp)} MVP`);
    const top = [...(stats.heroes ?? [])]
      .sort((a, b) => b.matches - a.matches)
      .slice(0, 3)
      .map((h) => esc(heroName(h.heroId)))
      .join(', ');
    if (top) lines.push(`🦸 Top: ${top}`);
  }
  lines.push('');
  lines.push('<i>Buka bot untuk detail lengkap →</i>');
  return lines.join('\n');
};

/** Halaman skins, dengan pagination offset. */
export const renderSkinsPage = (data, offset = 0) => {
  const skins = data.profile?.skins ?? [];
  if (!skins.length) return paginate(['⚠️ Daftar skin tidak tersedia.']);
  offset = clampOffset(offset, skins.length, 10);
  const page = skins.slice(offset, offset + 10);
  const lines = [];
  lines.push(`🎨 <b>Skin (${offset + 1}–${offset + page.length} dari ${skins.length})</b>`);
  lines.push('');
  for (const skinId of page) {
    lines.push(`${esc(skinName(skinId))} · ${esc(skinCategory(skinId))}`);
  }
  return paginate(lines.join('\n'));
};