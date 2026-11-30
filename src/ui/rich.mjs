import {
  esc,
  num,
  heroName,
  relativeTime,
  winLossIcon,
  stripColor,
  skinName,
  skinCategory,
  skinLabel,
  skinOnlyName,
  renderSkinListPage,
  clampOffset,
  starName,
} from './format.mjs';
import { modeName } from './labels.mjs';
import { rankOf } from '../../mlbb.mjs';

/**
 * Rich Messages (Bot API 10.1+) — HTML khusus dengan <table>, <h3>, <hr/>, <details>.
 * Semua renderer mengembalikan string html untuk field rich_message.html.
 * Pengiriman dilakukan lewat helper di senders.mjs dengan fallback ke HTML biasa.
 */

const pct = (v) => String(v ?? 0).replace('.', ',') + '%';

/** Kartu utama /stalk versi rich. */
export const richStalkCard = (data) => {
  const { profile, stats } = data;
  const p = profile ?? {};
  const s = stats ?? {};
  const parts = [];

  if (p.nameDisplay?.tag) parts.push(`<p>🛡️ <b>${esc(p.nameDisplay.tag)}</b></p>`);
  parts.push(`<h3>👤 ${esc(p.name ?? 'Tidak diketahui')}</h3>`);

  // Identitas
  const idRows = [
    ['Level', String(p.level ?? '?')],
    ['ID', `<code>${data.roleId} (${data.zoneId})</code>`],
  ];
  if (p.rank?.fullName) idRows.push(['Rank', `🏅 <b>${esc(starName(p.rank))}</b>`]);
  if (p.peakRank?.fullName) idRows.push(['Rank tertinggi', `⭐ ${esc(starName(p.peakRank))}`]);
  if (p.creditScore) idRows.push(['Credit score', `${p.creditScore}`]);
  if (p.nameDisplay?.title) idRows.push(['Title', `🏷️ ${esc(p.nameDisplay.title)}`]);
  if (p.certified) idRows.push(['Verifikasi', '✅ verified']);
  const loc = Array.isArray(p.location) ? p.location.filter(Boolean).join(', ') : p.countryCode;
  if (loc) idRows.push(['Lokasi', `🌏 ${esc(loc)}`]);
  const lastLogin = relativeTime(p.lastLogin);
  if (lastLogin) idRows.push(['Terakhir online', lastLogin]);

  parts.push(
    `<table bordered compact><caption>🪪 Identitas</caption>` +
      idRows.map(([k, v]) => `<tr><td>${k}</td><td align="right">${v}</td></tr>`).join('') +
      `</table>`,
  );

  if (p.signature) parts.push(`<blockquote>📝 ${esc(stripColor(p.signature))}</blockquote>`);

  // Karier
  if (s.totalMatches !== undefined) {
    const rows = [
      ['Total match', `<b>${num(s.totalMatches)}</b>`],
      ['Menang / kalah', `${num(s.wins)} / ${num(s.losses)}`],
      ['Win rate', `<b>${pct(s.winRate)}</b>`],
      ['MVP', `🏆 ${num(s.mvp)} · kalah ${num(s.loseMvp ?? 0)}`],
      ['Avg KDA', String(s.avg?.kda ?? 0).replace('.', ',')],
      ['Avg damage', num(s.avg?.damage)],
      ['Avg gold', num(s.avg?.money)],
      [
        'Multikill',
        `${s.kills?.double ?? 0}×2 · ${s.kills?.triple ?? 0}×3 · ${s.kills?.quadra ?? 0}×4 · ${s.kills?.penta ?? 0}×5`,
      ],
    ];
    parts.push(
      `<table bordered compact><caption>📊 Karier</caption>` +
        rows.map(([k, v]) => `<tr><td>${k}</td><td align="right">${v}</td></tr>`).join('') +
        `</table>`,
    );
  }

  // Lane mastery
  if (p.laneMastery?.styles?.length) {
    const rows = p.laneMastery.styles
      .map(
        (x) =>
          `<tr><td>${esc(x.lane)}</td><td>${esc(x.title)}</td><td align="right">Lv${x.level}</td><td align="right">${num(x.points)}</td></tr>`,
      )
      .join('');
    parts.push(
      `<table bordered striped compact><caption>🧭 Lane Mastery</caption><tr><th>Lane</th><th>Title</th><th>Level</th><th>Poin</th></tr>${rows}</table>`,
    );
  }

  // Sosial & pengunjung
  const socialRows = [
    ['Like', `👍 ${num(p.likes ?? 0)}`],
    ['Battle like', `⚔️ ${num(p.battleLikes ?? 0)}`],
    ['Following', num(p.following ?? 0)],
    ['Followers', num(p.followers ?? 0)],
    ['Pengunjung', `👀 ${num(p.watcherNum ?? 0)}`],
  ];
  parts.push(
    `<table bordered compact><caption>🤝 Sosial</caption>` +
      socialRows.map(([k, v]) => `<tr><td>${k}</td><td align="right">${v}</td></tr>`).join('') +
      `</table>`,
  );

  const visitors = (p.visitors ?? []).filter((v) => v && v.roleId).slice(0, 3);
  if (visitors.length) {
    const rows = visitors
      .map(
        (v) =>
          `<tr><td>Lv${v.level ?? '?'}</td><td align="right"><code>${esc(v.roleId)} (${esc(v.zoneId)})</code></td></tr>`,
      )
      .join('');
    parts.push(
      `<table bordered striped compact><caption>👀 Pengunjung terakhir</caption><tr><th>Level</th><th>ID</th></tr>${rows}</table>`,
    );
  }

  // Koleksi
  if (p.collection) {
    const c = p.collection;
    const rows = [
      ['Level kolektor', `<b>${c.level ?? 0}</b>`],
      ['Poin', `${num(c.points)}${c.nextLevelPoints > c.points ? ` / ${num(c.nextLevelPoints)}` : ''}`],
    ];
    if (c.nextLevelPoints > c.points) {
      rows.push(['Menuju Lv ' + ((c.level ?? 0) + 1), `kurang ${num(c.nextLevelPoints - c.points)} pts`]);
    }
    if (c.maxedQualities) rows.push(['Kualitas max', `${c.maxedQualities}`]);
    rows.push(['Hero / skin', `🦸 ${p.heroCount ?? 0} · 🎨 ${p.skinCount ?? 0}`]);
    parts.push(
      `<table bordered compact><caption>💎 Koleksi</caption>` +
        rows.map(([k, v]) => `<tr><td>${k}</td><td align="right">${v}</td></tr>`).join('') +
        `</table>`,
    );

    const q = Object.entries(c.qualities ?? {});
    if (q.length) {
      parts.push(
        `<table bordered striped compact><caption>🎨 Kualitas skin</caption><tr><th>Kualitas</th><th>Jumlah</th></tr>` +
          q.map(([k, v]) => `<tr><td>${esc(k)}</td><td align="right">${num(v)}</td></tr>`).join('') +
          `</table>`,
      );
    }
  }

  // Afinitas
  const aff = (p.affinity ?? []).filter((a) => a && a.name);
  if (aff.length) {
    const rel = { partner: '❤️ Partner', sibling: '👥 Sibling' };
    const rows = aff
      .slice(0, 3)
      .map(
        (a) =>
          `<tr><td>${rel[a.relation] ?? esc(a.relation ?? '-')}</td><td>${esc(stripColor(a.name))}</td><td align="right">Lv${a.level ?? '?'}</td></tr>`,
      )
      .join('');
    parts.push(
      `<table bordered striped compact><caption>💞 Afinitas</caption><tr><th>Relasi</th><th>Nama</th><th>Level</th></tr>${rows}</table>`,
    );
  }

  // Match terakhir
  const matches = s.matches ?? [];
  if (matches.length) {
    const rows = matches
      .slice(0, 5)
      .map((m) => {
        const d = m.detail ?? {};
        const time = relativeTime(m.time);
        return (
          `<tr><td>${winLossIcon(m)}</td><td>${esc(heroName(d.heroId))}</td>` +
          `<td align="center">${d.kills ?? 0}/${d.deaths ?? 0}/${d.assists ?? 0}</td>` +
          `<td align="right"><i>${time ?? ''}</i></td></tr>`
        );
      })
      .join('');
    parts.push(
      `<table bordered striped compact><caption>⚔️ Match terakhir</caption><tr><th></th><th>Hero</th><th>KDA</th><th>Kapan</th></tr>${rows}</table>`,
    );
    if (matches.length > 5) parts.push(`<footer>… ${matches.length - 5} match lagi via tombol ⚔️ Matches</footer>`);
  }

  if (data.errors && Object.keys(data.errors).length) {
    parts.push(`<p>⚠️ <i>sebagian data gagal: ${esc(Object.keys(data.errors).join(', '))}</i></p>`);
  }

  return parts.join('\n');
};
;

/** Halaman stats versi rich (dengan tabel per mode). */
export const richStatsPage = (data) => {
  const s = data.stats;
  if (!s) return '<p>⚠️ Data statistik tidak tersedia untuk player ini.</p>';
  const parts = [];
  parts.push(`<h3>📊 ${esc(s.name ?? data.roleId)}</h3>`);
  parts.push(
    `<table bordered compact>` +
      `<tr><td>Total</td><td align="right">${num(s.totalMatches)} match (${num(s.wins)}W/${num(s.losses)}L)</td></tr>` +
      `<tr><td>Win rate</td><td align="right"><b>${pct(s.winRate)}</b></td></tr>` +
      `<tr><td>MVP</td><td align="right">${num(s.mvp)} · kalah ${num(s.loseMvp ?? 0)}</td></tr>` +
      `<tr><td>Minggu ini</td><td align="right">${num(s.weekMatches ?? 0)} match · skor ${num(s.weekScore ?? 0)}</td></tr>` +
      `<tr><td>Avg KDA / join</td><td align="right">${String(s.avg?.kda ?? 0).replace('.', ',')} / ${String(s.avg?.join ?? 0).replace('.', ',')}%</td></tr>` +
      `<tr><td>Avg damage / gold</td><td align="right">${num(s.avg?.damage)} / ${num(s.avg?.money)}</td></tr>` +
      (s.seasonMaxRankId ? `<tr><td>Rank musim</td><td align="right">${esc(starName(rankOf(s.seasonMaxRankId)))}</td></tr>` : '') +
      (s.reputation ? `<tr><td>Reputasi</td><td align="right">${num(s.reputation)}</td></tr>` : '') +
      (data.profile?.mcl?.weekly?.length
        ? `<tr><td>MCL</td><td align="right">minggu ${data.profile.mcl.weekly.join('/')} · musim ${(data.profile.mcl.season ?? []).join('/')}</td></tr>`
        : '') +
      `</table>`,
  );

  const byType = s.byType ?? {};
  const types = Object.keys(byType);
  if (types.length) {
    const rows = types
      .slice(0, 12)
      .map((type) => {
        const t = byType[type];
        const wr = t.matches > 0 ? ((t.wins / t.matches) * 100).toFixed(1).replace('.', ',') : '0';
        return `<tr><td>${esc(modeName(type))}</td><td align="right">${num(t.matches)}</td><td align="right">${wr}%</td><td align="right">${t.mvp}</td></tr>`;
      })
      .join('');
    parts.push(`<table bordered striped compact><caption>Per mode</caption><tr><th>Mode</th><th>Match</th><th>WR</th><th>MVP</th></tr>${rows}</table>`);
  }
  return parts.join('\n');
};

/** Halaman heroes versi rich — tabel urut jumlah match. */
export const richHeroesPage = (data, offset = 0) => {
  const heroes = data.stats?.heroes ?? [];
  if (!heroes.length) return '<p>⚠️ Data hero tidak tersedia.</p>';
  const sorted = [...heroes].sort((a, b) => b.matches - a.matches);
  offset = clampOffset(offset, sorted.length, 10);
  const page = sorted.slice(offset, offset + 10);
  const rows = page
    .map((h) => {
      const wr = h.matches > 0 ? ((h.wins / h.matches) * 100).toFixed(1).replace('.', ',') : '0';
      const skin = skinOnlyName(h.skinId);
      return `<tr><td>${esc(heroName(h.heroId))}</td><td align="right">${num(h.matches)}</td><td align="right">${num(h.wins)}</td><td align="right">${wr}%</td><td>${skin ? esc(skin) : '—'}</td></tr>`;
    })
    .join('');
  return (
    `<h3>🦸 Hero (${offset + 1}–${offset + page.length} dari ${sorted.length})</h3>` +
    `<table bordered striped compact><tr><th>Hero</th><th>Match</th><th>Win</th><th>WR</th><th>Skin dipakai</th></tr>${rows}</table>`
  );
};

/** Halaman matches versi rich. */
export const richMatchesPage = (data, offset = 0) => {
  const matches = data.stats?.matches ?? [];
  if (!matches.length) return '<p>⚠️ Riwayat match tidak tersedia.</p>';
  offset = clampOffset(offset, matches.length, 5);
  const page = matches.slice(offset, offset + 5);
  const rows = page
    .map((m) => {
      const d = m.detail ?? {};
      const time = relativeTime(m.time);
      const dur = `${Math.floor((m.duration ?? 0) / 60)}m${(m.duration ?? 0) % 60}s`;
      const extras = [];
      if (d.maxKillNoDeath) extras.push(`🔥${d.maxKillNoDeath}`);
      if (d.monsters) extras.push(`🐢${d.monsters}`);
      const meta = `${modeName(m.pvpType)}${extras.length ? ` ${extras.join(' ')}` : ''}`;
      return (
        `<tr><td>${winLossIcon(m)}</td><td>${esc(heroName(d.heroId))}</td>` +
        `<td align="center">${d.kills ?? 0}/${d.deaths ?? 0}/${d.assists ?? 0}</td>` +
        `<td align="right">${num(d.heroDamage)}</td><td align="right">${dur}</td>` +
        `<td>${esc(meta)}</td><td align="right"><i>${time ?? ''}</i></td></tr>`
      );
    })
    .join('');
  return (
    `<h3>⚔️ Match (${offset + 1}–${offset + page.length} dari ${matches.length})</h3>` +
    `<table bordered striped compact><tr><th></th><th>Hero</th><th>KDA</th><th>Damage</th><th>Durasi</th><th>Mode</th><th>Kapan</th></tr>${rows}</table>`
  );
};

/** Compare versi rich — tabel 3 kolom dengan 👑. */
export const richComparePage = (a, b) => {
  const pa = a.profile ?? {};
  const pb = b.profile ?? {};
  const sa = a.stats ?? {};
  const sb = b.stats ?? {};

  const cell = (va, vb, higherBetter = true) => {
    const na = Number(String(va).replace(/[^\d.-]/g, ''));
    const nb = Number(String(vb).replace(/[^\d.-]/g, ''));
    let ma = '';
    let mb = '';
    if (Number.isFinite(na) && Number.isFinite(nb) && na !== nb) {
      const aWins = higherBetter ? na > nb : na < nb;
      ma = aWins ? ' 👑' : '';
      mb = aWins ? '' : ' 👑';
    }
    return `<td align="right"><b>${esc(va)}</b>${ma}</td><td align="right"><b>${esc(vb)}</b>${mb}</td>`;
  };
  const row = (label, va, vb, higherBetter = true) => `<tr><td>${label}</td>${cell(va, vb, higherBetter)}</tr>`;

  return (
    `<h3>⚖️ ${esc(pa.name ?? 'A')} vs ${esc(pb.name ?? 'B')}</h3>` +
    `<p>A: <code>${a.roleId} (${a.zoneId})</code> · B: <code>${b.roleId} (${b.zoneId})</code></p>` +
    `<table bordered striped compact>` +
    `<tr><th>Metric</th><th>A</th><th>B</th></tr>` +
    row('🏅 Rank', pa.rank ? starName(pa.rank) : 'Unranked', pb.rank ? starName(pb.rank) : 'Unranked') +
    row('⭐ Tertinggi', pa.peakRank ? starName(pa.peakRank) : '-', pb.peakRank ? starName(pb.peakRank) : '-') +
    row('⭐ Level', pa.level ?? 0, pb.level ?? 0) +
    row('⚔️ Match', num(sa.totalMatches ?? 0), num(sb.totalMatches ?? 0)) +
    row('🎯 WR', pct(sa.winRate), pct(sb.winRate)) +
    row('🏆 MVP', num(sa.mvp ?? 0), num(sb.mvp ?? 0)) +
    row('🔪 KDA', String(sa.avg?.kda ?? 0), String(sb.avg?.kda ?? 0)) +
    row('💯 Credit', pa.creditScore ?? 0, pb.creditScore ?? 0) +
    row('👍 Likes', num(pa.likes ?? 0), num(pb.likes ?? 0)) +
    row('🦸 Hero', pa.heroCount ?? 0, pb.heroCount ?? 0) +
    row('🎨 Skin', pa.skinCount ?? 0, pb.skinCount ?? 0) +
    `</table><footer>👑 = lebih unggul</footer>`
  );
};

/** Halaman skins versi rich — tabel ID + hero + nama. */
export const richSkinsPage = (data, offset = 0) => {
  const skins = data.profile?.skins ?? [];
  if (!skins.length) return '<p>⚠️ Daftar skin tidak tersedia.</p>';
  offset = clampOffset(offset, skins.length, 10);
  const page = skins.slice(offset, offset + 10);
  const rows = page
    .map((skinId) => {
      const name = esc(skinName(skinId));
      const parts = name.split(' — ');
      const hero = parts[0] ?? 'Tidak diketahui';
      const skinNamePart = parts[1] ?? 'Tidak diketahui';
      return `<tr><td align="right">${skinId}</td><td>${hero}</td><td>${skinNamePart}</td><td>${esc(skinCategory(skinId))}</td></tr>`;
    })
    .join('');
  return (
    `<h3>🎨 Skin (${offset + 1}–${offset + page.length} dari ${skins.length})</h3>` +
    `<table bordered striped compact><tr><th>ID</th><th>Hero</th><th>Nama</th><th>Kategori</th></tr>${rows}</table>`
  );
};

/** Daftar skin hasil pencarian/kategori/hero versi rich — tabel ID + hero + nama + kategori. */
export const richSkinListPage = (title, list, offset = 0) => {
  if (!list.length) return `<p>⚠️ ${esc(title)}: tidak ada hasil.</p>`;
  offset = clampOffset(offset, list.length, 10);
  const page = list.slice(offset, offset + 10);
  const rows = page
    .map(
      (s) =>
        `<tr><td align="right">${s.id}</td><td>${esc(heroName(s.heroId))}</td><td>${esc(s.name)}</td><td>${esc(s.category)}</td></tr>`,
    )
    .join('');
  return (
    `<h3>🎨 ${esc(title)} (${offset + 1}–${offset + page.length} dari ${list.length})</h3>` +
    `<table bordered striped compact><tr><th>ID</th><th>Hero</th><th>Nama</th><th>Kategori</th></tr>${rows}</table>`
  );
};

/** Menu pilihan kategori versi rich — tabel ringkas nama + jumlah, per halaman. */
export const richCategoryMenu = (stats, offset = 0, { title = 'Kategori Skin' } = {}) => {
  const perPage = 9;
  const page = stats.slice(offset, offset + perPage);
  const rows = page
    .map((c) => `<tr><td>${esc(c.name)}</td><td align="right">${c.count}</td></tr>`)
    .join('');
  return (
    `<h3>🏷️ ${esc(title)} (${offset + 1}–${offset + page.length} dari ${stats.length})</h3>` +
    `<p>Pilih kategori lewat tombol di bawah.</p>` +
    `<table bordered striped compact><tr><th>Kategori</th><th>Jumlah</th></tr>${rows}</table>`
  );
};