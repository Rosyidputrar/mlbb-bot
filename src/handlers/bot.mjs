import { queue } from '../queue.mjs';
import { cache } from '../cache.mjs';
import { breaker } from '../breaker.mjs';
import { config } from '../config.mjs';
import { store, MAX_WATCH_PER_USER } from '../db.mjs';
import { stats } from '../stats.mjs';
import { maybeSnapshot } from '../jobs/watcher.mjs';
import { texts, errorMessageFor } from '../ui/texts.mjs';
import { parseIds, fetchPlayer, StalkBusyError, MoontonDownError, rankOf } from '../service/stalker.mjs';
import {
  renderStalkCard,
  renderStatsPage,
  renderHeroesPage,
  renderMatchesPage,
  renderInlineCard,
  renderComparePage,
  renderSkinsPage,
  renderSkinListPage,
  skinCategories,
  skinCategoryStats,
  categoryStatsOf,
  playerSkinsOfCategory,
  renderCategoryMenuPage,
  searchSkinsByName,
  skinsOfHero,
  skinsOfCategory,
  findHeroId,
  heroName,
  clampOffset,
} from '../ui/format.mjs';
import {
  richStalkCard,
  richStatsPage,
  richHeroesPage,
  richMatchesPage,
  richComparePage,
  richSkinsPage,
  richSkinListPage,
  richCategoryMenu,
} from '../ui/rich.mjs';
import { sendRich, editRich, richSupported } from '../ui/senders.mjs';
import { handlePoster } from '../poster/handler.mjs';
import {
  stalkCardKb,
  pageKb,
  backKb,
  skinsPageKb,
  categoryMenuKb,
  skinListKb,
  btn,
  mainMenuKb,
  refreshAllowed,
  markRefresh,
  refreshCooldownLeft,
} from '../ui/keyboards.mjs';

const startedAt = Date.now();

const isGroup = (ctx) => ['group', 'supergroup'].includes(ctx.chat?.type ?? '');

/** Render sepasang format: pages (HTML klasik) + richHtml (Rich Messages). */
const renderPair = (kind, result, offset = 0) => {
  switch (kind) {
    case 'p':
      return { pages: renderStalkCard(result), richHtml: richStalkCard(result) };
    case 's':
      return { pages: renderStatsPage(result), richHtml: richStatsPage(result) };
    case 'h':
      return { pages: renderHeroesPage(result, offset), richHtml: richHeroesPage(result, offset) };
    case 'm':
      return { pages: renderMatchesPage(result, offset), richHtml: richMatchesPage(result, offset) };
    case 'i':
      return { pages: renderSkinsPage(result, offset), richHtml: richSkinsPage(result, offset) };
    default:
      return { pages: renderStalkCard(result), richHtml: richStalkCard(result) };
  }
};

/**
 * Kirim halaman ke user. Rich Messages dicoba dulu bila didukung.
 * Di grup (callback), coba ephemeral (API 10.2+) agar hanya penekan yang melihat.
 */
const sendDetailPages = async (ctx, rendered, replyMarkup) => {
  const ephemeralParams =
    isGroup(ctx) && ctx.callbackQuery?.id ? { callback_query_id: ctx.callbackQuery.id } : undefined;

  if (ephemeralParams) {
    try {
      if (richSupported() && rendered.richHtml) {
        await ctx.api.raw.sendRichMessage({
          chat_id: ctx.chat.id,
          rich_message: { html: rendered.richHtml },
          reply_markup: replyMarkup,
          ephemeral_message_parameters: ephemeralParams,
        });
        return;
      }
    } catch {
      // fallback ke ephemeral HTML / pesan biasa di bawah
    }
    try {
      await ctx.api.raw.sendMessage({
        chat_id: ctx.chat.id,
        text: rendered.pages[0],
        parse_mode: 'HTML',
        link_preview_options: { is_disabled: true },
        reply_markup: replyMarkup,
        ephemeral_message_parameters: ephemeralParams,
      });
      for (const extra of rendered.pages.slice(1)) {
        await ctx.api.raw.sendMessage({
          chat_id: ctx.chat.id,
          text: extra,
          parse_mode: 'HTML',
          link_preview_options: { is_disabled: true },
          ephemeral_message_parameters: ephemeralParams,
        });
      }
      return;
    } catch {
      // client/API belum dukung ephemeral → fallback pesan biasa
    }
  }

  // chat pribadi / fallback grup: rich dulu, lalu HTML klasik
  const msg = await sendRich(ctx, {
    html: rendered.pages[0],
    richHtml: rendered.richHtml,
    replyMarkup,
  }).catch(async (error) => {
    // rich gagal tak terduga → kirim HTML klasik
    return ctx.reply(rendered.pages[0], {
      parse_mode: 'HTML',
      link_preview_options: { is_disabled: true },
      reply_markup: replyMarkup,
    });
  });
  // halaman tambahan hanya ada di mode HTML klasik (rich muat semua dalam 1 pesan)
  if (!richSupported()) {
    for (const extra of rendered.pages.slice(1)) {
      await ctx.reply(extra, { parse_mode: 'HTML', link_preview_options: { is_disabled: true } });
    }
  }
  return msg;
};

/** Bangun keyboard kartu dengan state tombol refresh (disabled + label cooldown). */
const buildCardKb = (ctx, roleId, zoneId) => {
  const leftMs = refreshCooldownLeft(ctx.from?.id, roleId, zoneId);
  if (leftMs > 0) {
    return stalkCardKb(roleId, zoneId, { refreshDisabled: true, refreshLabel: `🔄 (${Math.ceil(leftMs / 1000)}s)` });
  }
  return stalkCardKb(roleId, zoneId);
};

/** Alur stalk penuh: pesan "memproses" → edit jadi hasil/error. */
export const runStalk = async (ctx, ids, { force = false } = {}) => {
  const target = `${ids.roleId} (${ids.zoneId})`;
  const progressMsg = await ctx.reply(texts.processing(target, 0), { parse_mode: 'HTML' });
  stats.bump('stalkRequests', true);
  store.userBumpStalk(ctx.from?.id);

  try {
    const { result, cached, storedAt } = await fetchPlayer(ids.roleId, ids.zoneId, {
      force,
      onPosition: async (position) => {
        if (position > 0) {
          await ctx.api
            .editMessageText(ctx.chat.id, progressMsg.message_id, texts.processing(target, position), {
              parse_mode: 'HTML',
            })
            .catch(() => {});
        }
      },
    });
    stats.bump(cached ? 'cacheHits' : 'cacheMisses');
    maybeSnapshot(ids.roleId, ids.zoneId, result);

    const rendered = renderPair('p', result);
    const kb = buildCardKb(ctx, ids.roleId, ids.zoneId);
    await editRich(ctx, progressMsg.message_id, {
      html: rendered.pages[0],
      richHtml: rendered.richHtml,
      replyMarkup: kb,
    }).catch(() =>
      sendRich(ctx, { html: rendered.pages[0], richHtml: rendered.richHtml, replyMarkup: kb }).catch(() => {}),
    );
    if (!richSupported()) {
      for (const extra of rendered.pages.slice(1)) {
        await ctx.reply(extra, { parse_mode: 'HTML', link_preview_options: { is_disabled: true } });
      }
    }
    if (cached && storedAt) {
      const ageMin = Math.max(1, Math.round((Date.now() - storedAt) / 60000));
      await ctx
        .reply(`⚡ dari cache (${ageMin} menit lalu) — tekan 🔄 Refresh untuk data terbaru`, {
          reply_parameters: { message_id: progressMsg.message_id, allow_sending_without_reply: true },
        })
        .catch(() => {});
    }
  } catch (error) {
    if (error instanceof StalkBusyError) {
      stats.bump('busyRejections');
    } else {
      stats.bump('moontonErrors');
    }
    let text;
    if (error instanceof StalkBusyError) text = texts.busy(queue.pendingCount);
    else if (error instanceof MoontonDownError) text = texts.moontonDown(Math.ceil(error.retryInMs / 60000));
    else text = errorMessageFor(error);
    await ctx.api
      .editMessageText(ctx.chat.id, progressMsg.message_id, text, { parse_mode: 'HTML' })
      .catch(() => ctx.reply(text, { parse_mode: 'HTML' }));
  }
};

export const registerCommands = (bot) => {
  bot.command('start', async (ctx) => {
    // deep link: /start stalk_<roleId>_<zoneId>
    const payload = String(ctx.match ?? '').trim();
    const deep = payload.match(/^stalk_(\d{3,})_(\d{2,})$/);
    if (deep) {
      await runStalk(ctx, { roleId: Number(deep[1]), zoneId: Number(deep[2]) });
      return;
    }
    await ctx.reply(texts.welcome(ctx.me.username ? `@${ctx.me.username}` : 'MLBB Stalker'), {
      parse_mode: 'HTML',
      reply_markup: mainMenuKb(),
    });
  });

  bot.command('help', async (ctx) => {
    await ctx.reply(texts.help, { parse_mode: 'HTML', reply_markup: mainMenuKb() });
  });

  bot.command('myid', async (ctx) => {
    await ctx.reply(texts.myid, { parse_mode: 'HTML' });
  });

  bot.command('ping', async (ctx) => {
    const uptime = Math.round((Date.now() - startedAt) / 1000);
    const state = breaker.state;
    await ctx.reply(
      `🏓 <b>Pong!</b>\n` +
        `uptime: ${Math.floor(uptime / 60)}m ${uptime % 60}s\n` +
        `antrean: ${queue.pendingCount} job\n` +
        `cache: ${cache.size} entri\n` +
        `moonton: ${state === 'closed' ? '🟢 OK' : state === 'half-open' ? '🟡 tes' : '🔴 down'}\n` +
        `render: ${richSupported() ? '✨ rich (coba)' : '📄 HTML klasik'}\n` +
        `node: ${process.version}`,
      { parse_mode: 'HTML' },
    );
  });

  bot.command('rank', async (ctx) => {
    const level = Number(ctx.match);
    if (!Number.isFinite(level) || level <= 0) {
      await ctx.reply('Pakai: /rank 77', { parse_mode: 'HTML' });
      return;
    }
    await ctx.reply(texts.rankCheck(level, rankOf(level)), { parse_mode: 'HTML' });
  });

  bot.command(['stalk', 'stats'], async (ctx) => {
    const isStats = (ctx.msg?.text ?? '').startsWith('/stats');
    const ids = parseIds(ctx.match) ?? parseIds(ctx.msg?.text?.split(/\s+/).slice(1).join(' '));
    if (!ids) {
      await ctx.reply(texts.invalidIds, { parse_mode: 'HTML' });
      return;
    }
    if (isStats) await runStatsPage(ctx, ids);
    else await runStalk(ctx, ids);
  });

  bot.command('poster', async (ctx) => {
    const text = String(ctx.match ?? '').trim();
    const ids = parseIds(text) ?? parseIds(text.replace(/[()]/g, ' '));
    if (!ids) {
      await ctx.reply(
        '🖼️ Render poster HD koleksi player:\n<code>/poster 8961254 2201</code>',
        { parse_mode: 'HTML' },
      );
      return;
    }
    const progressMsg = await ctx.reply(texts.processing(`${ids.roleId} (${ids.zoneId})`, 0), { parse_mode: 'HTML' });
    try {
      const { result } = await fetchPlayer(ids.roleId, ids.zoneId);
      await ctx.api.deleteMessage(ctx.chat.id, progressMsg.message_id).catch(() => {});
      await handlePoster(ctx, { roleId: ids.roleId, zoneId: ids.zoneId, result });
    } catch (error) {
      await ctx.api
        .editMessageText(ctx.chat.id, progressMsg.message_id, errorMessageFor(error), { parse_mode: 'HTML' })
        .catch(() => ctx.reply(errorMessageFor(error), { parse_mode: 'HTML' }));
    }
  });

  bot.command('compare', async (ctx) => {
    const text = String(ctx.match ?? '').trim();
    const parts = text.split(/\s*(?:vs|\||,)\s*|\s+/i).filter(Boolean);
    const tokens = [];
    for (const p of parts) {
      const ids = parseIds(p) ?? parseIds(p.replace(/[()]/g, ' '));
      if (ids) tokens.push(ids);
    }
    // format lain: "id1 zone1 id2 zone2"
    if (tokens.length < 2) {
      const nums = text.match(/\d{2,}/g) ?? [];
      if (nums.length === 4) {
        tokens.push({ roleId: Number(nums[0]), zoneId: Number(nums[1]) }, { roleId: Number(nums[2]), zoneId: Number(nums[3]) });
      }
    }
    if (tokens.length !== 2) {
      await ctx.reply(
        '⚖️ Bandingkan 2 player:\n<code>/compare 190512150 2981 vs 8961254 2201</code>',
        { parse_mode: 'HTML' },
      );
      return;
    }
    stats.bump('compareRequests', true);
    const progress = await ctx.reply('⏳ Mengambil data kedua player… (2× antrean)', { parse_mode: 'HTML' });
    try {
      const [a, b] = [await fetchPlayer(tokens[0].roleId, tokens[0].zoneId), await fetchPlayer(tokens[1].roleId, tokens[1].zoneId)];
      const pages = renderComparePage(a.result, b.result);
      const richHtml = richComparePage(a.result, b.result);
      await editRich(ctx, progress.message_id, { html: pages[0], richHtml })
        .catch(() => sendRich(ctx, { html: pages[0], richHtml }).catch(() => {}));
      if (!richSupported()) {
        for (const extra of pages.slice(1)) await ctx.reply(extra, { parse_mode: 'HTML' });
      }
    } catch (error) {
      await ctx.api
        .editMessageText(ctx.chat.id, progress.message_id, errorMessageFor(error), { parse_mode: 'HTML' })
        .catch(() => {});
    }
  });

  bot.command('skins', async (ctx) => {
    const text = String(ctx.match ?? '').trim();
    const ids = parseIds(text) ?? parseIds(text.replace(/[()]/g, ' '));
    if (!ids) {
      await ctx.reply(
        '🎨 Tampilkan daftar skin player:\n<code>/skins 190512150 2981</code>',
        { parse_mode: 'HTML' },
      );
      return;
    }
    const progressMsg = await ctx.reply(texts.processing(`${ids.roleId} (${ids.zoneId})`, 0), { parse_mode: 'HTML' });
    try {
      const { result } = await fetchPlayer(ids.roleId, ids.zoneId);
      const rendered = renderPair('i', result);
      const kb = skinsPageKb(ids.roleId, ids.zoneId, 0, (result.profile?.skins?.length ?? 0) > 10, false);
      await editRich(ctx, progressMsg.message_id, {
        html: rendered.pages[0],
        richHtml: rendered.richHtml,
        replyMarkup: kb,
      }).catch(() => sendRich(ctx, { html: rendered.pages[0], richHtml: rendered.richHtml, replyMarkup: kb }).catch(() => {}));
      if (!richSupported()) {
        for (const extra of rendered.pages.slice(1)) await ctx.reply(extra, { parse_mode: 'HTML' });
      }
    } catch (error) {
      await ctx.api
        .editMessageText(ctx.chat.id, progressMsg.message_id, errorMessageFor(error), { parse_mode: 'HTML' })
        .catch(() => ctx.reply(errorMessageFor(error), { parse_mode: 'HTML' }));
    }
  });

  // --- Jelajah skin (offline, data lokal — tanpa request Moonton) ---

  const sendSkinList = async (ctx, title, list, action, key, offset = 0, extraRows = []) => {
    const kb = skinListKb(action, key, offset, offset + 10 < list.length, offset > 0, extraRows);
    await sendRich(ctx, {
      html: renderSkinListPage(title, list, offset)[0],
      richHtml: richSkinListPage(title, list, offset),
      replyMarkup: kb,
    });
  };

  bot.command('skin', async (ctx) => {
    const query = String(ctx.match ?? '').trim();
    if (!query) {
      await ctx.reply('🔍 Cari skin berdasarkan nama:\n<code>/skin twilight waltz</code>', { parse_mode: 'HTML' });
      return;
    }
    if (Buffer.byteLength(query) > 50) {
      await ctx.reply('⚠️ Kata kunci terlalu panjang (maks 50 karakter). Persingkat lalu coba lagi.');
      return;
    }
    const list = searchSkinsByName(query);
    await sendSkinList(ctx, `Cari: ${query}`, list, 'c', `~${query}`);
  });

  bot.command('skinhero', async (ctx) => {
    const query = String(ctx.match ?? '').trim();
    if (!query) {
      await ctx.reply('🦸 Daftar skin milik satu hero:\n<code>/skinhero layla</code>', { parse_mode: 'HTML' });
      return;
    }
    const heroId = findHeroId(query);
    if (heroId == null) {
      await ctx.reply(`⚠️ Hero <b>${query}</b> tidak ditemukan. Coba nama lain.`, { parse_mode: 'HTML' });
      return;
    }
    const list = skinsOfHero(heroId);
    await sendSkinList(ctx, `Skin ${heroName(heroId)}`, list, 'ch', heroId);
  });

  bot.command('skincat', async (ctx) => {
    const query = String(ctx.match ?? '').trim();
    if (!query) {
      const stats = skinCategoryStats();
      await sendRich(ctx, {
        html: renderCategoryMenuPage(stats, 0)[0],
        richHtml: richCategoryMenu(stats, 0),
        replyMarkup: categoryMenuKb(stats, 0),
      });
      return;
    }
    const list = skinsOfCategory(query);
    if (!list.length) {
      await ctx.reply(`⚠️ Kategori <b>${query}</b> tidak ditemukan. Ketik <code>/skincat</code> untuk daftar lengkap.`, { parse_mode: 'HTML' });
      return;
    }
    await sendSkinList(ctx, `Kategori: ${query}`, list, 'c', query);
  });

  bot.command('watch', async (ctx) => {
    const arg = String(ctx.match ?? '').trim().toLowerCase();
    const sub = arg.split(/\s+/)[0] ?? '';

    if (sub === 'add') {
      const ids = parseIds(arg.slice(3));
      if (!ids) {
        await ctx.reply('Pakai: <code>/watch add 190512150 (2981)</code>', { parse_mode: 'HTML' });
        return;
      }
      const ok = store.watchAdd(ctx.from.id, ids.roleId, ids.zoneId);
      await ctx.reply(
        ok
          ? `👀 <b>${ids.roleId} (${ids.zoneId})</b> ditambahkan ke watchlist.\nBot akan memberi tahu jika rank/credit score berubah (dicek tiap 6 jam).`
          : `😵 Watchlist penuh (maks ${MAX_WATCH_PER_USER}). Hapus dulu dengan /watch del.`,
        { parse_mode: 'HTML' },
      );
      return;
    }

    if (sub === 'del') {
      const ids = parseIds(arg.slice(3));
      if (!ids) {
        await ctx.reply('Pakai: <code>/watch del 190512150 (2981)</code>', { parse_mode: 'HTML' });
        return;
      }
      const removed = store.watchDel(ctx.from.id, ids.roleId, ids.zoneId);
      await ctx.reply(removed ? '🗑️ Dihapus dari watchlist.' : '🤔 ID itu tidak ada di watchlist kamu.', { parse_mode: 'HTML' });
      return;
    }

    const list = store.watchList(ctx.from.id);
    if (!list.length) {
      await ctx.reply(
        `👀 <b>Watchlist kosong.</b>\n\nTambahkan player:\n<code>/watch add 190512150 (2981)</code>\n\nBot akan memantau perubahan rank & credit score tiap 6 jam.`,
        { parse_mode: 'HTML' },
      );
      return;
    }
    const lines = list.map((w, i) => `${i + 1}. <code>${w.role_id} (${w.zone_id})</code>`);
    await ctx.reply(
      `👀 <b>Watchlist kamu (${list.length}/${MAX_WATCH_PER_USER})</b>\n\n${lines.join('\n')}\n\nHapus: <code>/watch del id (zone)</code>`,
      { parse_mode: 'HTML' },
    );
  });

  bot.command('botstats', async (ctx) => {
    if (ctx.from?.id !== config.adminId) {
      await ctx.reply('🔒 Hanya admin.', { parse_mode: 'HTML' });
      return;
    }
    const s = stats.summary();
    const uptime = s.uptimeSeconds;
    const recent = store.usageRecent(14)
      .map((u) => `${u.day} ${u.kind}: ${u.count}`)
      .join('\n');
    await ctx.reply(
      `📈 <b>Statistik Bot</b>\n\n` +
        `uptime: ${Math.floor(uptime / 3600)}j ${Math.floor((uptime % 3600) / 60)}m\n` +
        `stalk: ${s.stalkRequests} · compare: ${s.compareRequests} · inline: ${s.inlineQueries}\n` +
        `cache hit: ${s.cacheHits} / miss: ${s.cacheMisses} (${s.cacheHitRate}%)\n` +
        `refresh: ${s.refreshRequests} · busy reject: ${s.busyRejections}\n` +
        `error Moonton: ${s.moontonErrors} · notifikasi watch: ${s.watchNotifications}\n\n` +
        `<b>7 hari terakhir (persisten):</b>\n<code>${recent || '(kosong)'}</code>`,
      { parse_mode: 'HTML' },
    );
  });

  bot.command('block', async (ctx) => {
    if (ctx.from?.id !== config.adminId) return;
    const userId = Number(String(ctx.match ?? '').trim());
    if (!Number.isSafeInteger(userId) || userId <= 0) {
      await ctx.reply('Pakai: /block <userId> (balas pesan user untuk lihat id-nya di /ping log)');
      return;
    }
    store.blockUser(userId);
    await ctx.reply(`🚫 User ${userId} diblokir.`);
  });
};

/** Halaman stats langsung (perintah /stats). */
export const runStatsPage = async (ctx, ids) => {
  const progressMsg = await ctx.reply(texts.processing(`${ids.roleId} (${ids.zoneId})`, 0), { parse_mode: 'HTML' });
  try {
    const { result } = await fetchPlayer(ids.roleId, ids.zoneId);
    const rendered = renderPair('s', result);
    const kb = backKb(ids.roleId, ids.zoneId);
    await editRich(ctx, progressMsg.message_id, {
      html: rendered.pages[0],
      richHtml: rendered.richHtml,
      replyMarkup: kb,
    }).catch(() => sendRich(ctx, { html: rendered.pages[0], richHtml: rendered.richHtml, replyMarkup: kb }).catch(() => {}));
    if (!richSupported()) {
      for (const extra of rendered.pages.slice(1)) await ctx.reply(extra, { parse_mode: 'HTML' });
    }
  } catch (error) {
    await ctx.api
      .editMessageText(ctx.chat.id, progressMsg.message_id, errorMessageFor(error), { parse_mode: 'HTML' })
      .catch(() => ctx.reply(errorMessageFor(error), { parse_mode: 'HTML' }));
  }
};

/** Kirim/ubah halaman skin: chat pribadi edit di tempat, grup kirim ephemeral. */
const showSkinPages = async (ctx, rendered, kb) => {
  if (!isGroup(ctx) && ctx.msg?.message_id) {
    try {
      await editRich(ctx, ctx.msg.message_id, {
        html: rendered.pages[0],
        richHtml: rendered.richHtml,
        replyMarkup: kb,
      });
    } catch (error) {
      if (!String(error?.description ?? error?.message ?? '').includes('not modified')) {
        await sendRich(ctx, { html: rendered.pages[0], richHtml: rendered.richHtml, replyMarkup: kb }).catch(() => {});
      }
    }
    if (!richSupported()) {
      for (const extra of rendered.pages.slice(1)) {
        await ctx.reply(extra, { parse_mode: 'HTML', link_preview_options: { is_disabled: true } });
      }
    }
    return;
  }
  await sendDetailPages(ctx, rendered, kb);
};

/** Callback jelajah skin (offline): menu kategori, daftar per kategori, per hero, hasil pencarian. */
const handleSkinBrowse = async (ctx, action, parts) => {
  await ctx.answerCallbackQuery();

  // Kategori milik player yang sedang dicek: ck:<roleId>:<zoneId>:<offset> | ck:...:<kategori>:<offset>
  if (action === 'ck') {
    const roleId = Number(parts[1]);
    const zoneId = Number(parts[2]);
    if (!Number.isSafeInteger(roleId) || !Number.isSafeInteger(zoneId)) return;

    const { result } = await fetchPlayer(roleId, zoneId);
    const skinIds = result.profile?.skins ?? [];
    const menuOffset = Number(parts[3]) || 0;

    // ck:role:zone:offset (4 bagian) → menu kategori milik player
    if (parts.length === 4) {
      const stats = categoryStatsOf(skinIds);
      await showSkinPages(
        ctx,
        {
          pages: renderCategoryMenuPage(stats, menuOffset, { title: 'Kategori Skin Player' }),
          richHtml: richCategoryMenu(stats, menuOffset, { title: 'Kategori Skin Player' }),
        },
        categoryMenuKb(stats, menuOffset, { roleId, zoneId }),
      );
      return;
    }

    const category = parts.slice(3, -1).join(':');
    const offset = Number(parts[parts.length - 1]) || 0;
    const list = playerSkinsOfCategory(skinIds, category);
    await showSkinPages(
      ctx,
      {
        pages: renderSkinListPage(`Kategori: ${category}`, list, offset),
        richHtml: richSkinListPage(`Kategori: ${category}`, list, offset),
      },
      skinListKb('ck', `${roleId}:${zoneId}:${category}`, offset, offset + 10 < list.length, offset > 0, [
        [btn('🏷️ Kategori', `ck:${roleId}:${zoneId}:0`, { style: 'primary' })],
        [btn('🔙 Profil', `p:${roleId}:${zoneId}`, { style: 'success' })],
      ]),
    );
    return;
  }

  if (action === 'ch') {
    const offset = Number(parts[parts.length - 1]) || 0;
    const heroId = Number(parts[1]);
    const list = skinsOfHero(heroId);
    await showSkinPages(
      ctx,
      {
        pages: renderSkinListPage(`Skin ${heroName(heroId)}`, list, offset),
        richHtml: richSkinListPage(`Skin ${heroName(heroId)}`, list, offset),
      },
      skinListKb('ch', heroId, offset, offset + 10 < list.length, offset > 0),
    );
    return;
  }

  // 'c' tanpa argumen → menu kategori halaman 1; 'cx:<offset>' → navigasi halaman menu
  const isMenu = parts.length === 1 || action === 'cx';
  if (isMenu) {
    const menuOffset = action === 'cx' ? Number(parts[1]) || 0 : 0;
    const stats = skinCategoryStats();
    await showSkinPages(
      ctx,
      {
        pages: renderCategoryMenuPage(stats, menuOffset),
        richHtml: richCategoryMenu(stats, menuOffset),
      },
      categoryMenuKb(stats, menuOffset),
    );
    return;
  }

  const offset = Number(parts[parts.length - 1]) || 0;
  const key = parts.slice(1, -1).join(':');

  if (key.startsWith('~')) {
    const query = key.slice(1);
    const list = searchSkinsByName(query);
    await showSkinPages(
      ctx,
      { pages: renderSkinListPage(`Cari: ${query}`, list, offset), richHtml: richSkinListPage(`Cari: ${query}`, list, offset) },
      skinListKb('c', key, offset, offset + 10 < list.length, offset > 0, [
        [btn('🏷️ Kategori', 'cx:0', { style: 'primary' })],
      ]),
    );
    return;
  }

  const list = skinsOfCategory(key);
  await showSkinPages(
    ctx,
    { pages: renderSkinListPage(`Kategori: ${key}`, list, offset), richHtml: richSkinListPage(`Kategori: ${key}`, list, offset) },
    skinListKb('c', key, offset, offset + 10 < list.length, offset > 0, [
      [btn('🏷️ Kategori', 'cx:0', { style: 'primary' })],
    ]),
  );
};

/** Router callback query (navigasi kartu). */
export const registerCallbacks = (bot) => {
  bot.on('callback_query:data', async (ctx) => {
    const raw = ctx.callbackQuery.data ?? '';
    const parts = raw.split(':');
    const action = parts[0];

    if (action === 'x') {
      await ctx.deleteMessage().catch(() => {});
      await ctx.answerCallbackQuery();
      return;
    }

    // --- Jelajah skin (offline, data lokal) — tidak butuh role/zone ---
    if (action === 'c' || action === 'cx' || action === 'ck' || action === 'ch') {
      await handleSkinBrowse(ctx, action, parts);
      return;
    }

    const roleId = Number(parts[1]);
    const zoneId = Number(parts[2]);
    if (!Number.isSafeInteger(roleId) || !Number.isSafeInteger(zoneId)) {
      await ctx.answerCallbackQuery({ text: 'Data tidak valid' });
      return;
    }

    if (action === 'r') {
      const check = refreshAllowed(ctx.from.id, roleId, zoneId);
      if (!check.allowed) {
        await ctx.answerCallbackQuery({ text: `🐌 Tunggu ${check.waitSeconds}s lagi`, show_alert: false });
        return;
      }
      markRefresh(ctx.from.id, roleId, zoneId);
      stats.bump('refreshRequests');
      await ctx.answerCallbackQuery({ text: '🔄 Mengambil data baru…' });
      cache.delete(`${roleId}:${zoneId}`);
      if (isGroup(ctx)) {
        // grup: hasil refresh dikirim ephemeral/detail, pesan kartu lama dibiarkan
        try {
          const { result } = await fetchPlayer(roleId, zoneId, { force: true });
          await sendDetailPages(ctx, renderPair('p', result), buildCardKb(ctx, roleId, zoneId));
        } catch (error) {
          await ctx.reply(errorMessageFor(error), { parse_mode: 'HTML' });
        }
        return;
      }
      await runStalk(ctx, { roleId, zoneId }, { force: true });
      return;
    }

    if (action === 'po') {
      await ctx.answerCallbackQuery();
      const { result } = await fetchPlayer(roleId, zoneId);
      await handlePoster(ctx, { roleId, zoneId, result });
      return;
    }

    if (!['p', 's', 'h', 'm', 'i'].includes(action)) {
      await ctx.answerCallbackQuery();
      return;
    }

    await ctx.answerCallbackQuery();
    const rawOffset = Number(parts[3]) || 0;
    try {
      const { result } = await fetchPlayer(roleId, zoneId);
      // koreksi offset dulu supaya judul dan tombol menunjuk halaman yang sama
      const offset = clampOffset(
        rawOffset,
        action === 'm'
          ? result.stats?.matches?.length ?? 0
          : action === 'h'
            ? result.stats?.heroes?.length ?? 0
            : result.profile?.skins?.length ?? 0,
        action === 'm' ? 5 : 10,
      );
      const rendered = renderPair(action, result, offset);
      let kb;
      if (action === 'p') {
        kb = buildCardKb(ctx, roleId, zoneId);
      } else if (action === 's') {
        kb = backKb(roleId, zoneId);
      } else if (action === 'h') {
        const total = result.stats?.heroes?.length ?? 0;
        kb = pageKb('h', roleId, zoneId, offset, offset + 10 < total, offset > 0);
      } else if (action === 'i') {
        const total = result.profile?.skins?.length ?? 0;
        kb = skinsPageKb(roleId, zoneId, offset, offset + 10 < total, offset > 0);
      } else {
        const total = result.stats?.matches?.length ?? 0;
        kb = pageKb('m', roleId, zoneId, offset, offset + 5 < total, offset > 0, 5);
      }

      if (isGroup(ctx)) {
        // grup: kirim halaman ephemeral, jangan edit pesan kartu bersama
        await sendDetailPages(ctx, rendered, kb);
        return;
      }

      // chat pribadi: edit kartu di tempat (rich dulu, fallback HTML)
      try {
        await editRich(ctx, ctx.msg.message_id, {
          html: rendered.pages[0],
          richHtml: rendered.richHtml,
          replyMarkup: kb,
        });
      } catch (editError) {
        // "message is not modified" saat konten sama → abaikan; lainnya → kirim baru
        if (!String(editError?.description ?? editError?.message ?? '').includes('not modified')) {
          await sendRich(ctx, { html: rendered.pages[0], richHtml: rendered.richHtml, replyMarkup: kb }).catch(() => {});
        }
      }
      if (!richSupported()) {
        for (const extra of rendered.pages.slice(1)) await ctx.reply(extra, { parse_mode: 'HTML' });
      }
    } catch (error) {
      if (isGroup(ctx)) {
        await ctx.answerCallbackQuery({ text: 'Gagal memuat data' }).catch(() => {});
      } else {
        await ctx.editMessageText(errorMessageFor(error), { parse_mode: 'HTML' }).catch(() => {});
      }
    }
  });
};

/** Inline mode: @bot 190512150 2981 → kartu ringkas. */
export const registerInline = (bot) => {
  bot.on('inline_query', async (ctx) => {
    const query = String(ctx.inlineQuery.query ?? '').trim();
    const botUsername = ctx.me.username ?? 'bot';
    const ids = parseIds(query);
    stats.bump('inlineQueries');

    const howtoArticle = {
      type: 'article',
      id: 'howto',
      title: 'Cara pakai: ketik ID player',
      input_message_content: {
        message_text:
          `🔎 Ketik <code>@${botUsername} 190512150 2981</code> untuk stalking player.\n` +
          `Atau buka bot langsung: https://t.me/${botUsername}`,
        parse_mode: 'HTML',
      },
      description: 'Format: GameID ZoneID',
    };

    if (!ids) {
      await ctx.answerInlineQuery([howtoArticle], { cache_time: 10 }).catch(() => {});
      return;
    }

    // data hanya dari cache — inline harus instan & tidak membuka sesi guest di jalur ini
    const hit = cache.get(`${ids.roleId}:${ids.zoneId}`);
    if (!hit) {
      // warm cache di background (lewat queue serial yang sama)
      fetchPlayer(ids.roleId, ids.zoneId).catch(() => {});
      await ctx
        .answerInlineQuery(
          [
            {
              type: 'article',
              id: 'pending',
              title: `Mengambil data ${ids.roleId} (${ids.zoneId})…`,
              description: 'Kirim sekali lagi dalam ±10 detik',
              input_message_content: {
                message_text: `⏳ Data <code>${ids.roleId} (${ids.zoneId})</code> sedang diambil. Ulangi query ini beberapa detik lagi.`,
                parse_mode: 'HTML',
              },
            },
            {
              type: 'article',
              id: 'open-bot',
              title: '📲 Buka bot untuk hasil lengkap',
              description: 'Kartu profil penuh + navigasi tombol',
              url: `https://t.me/${botUsername}?start=stalk_${ids.roleId}_${ids.zoneId}`,
              input_message_content: {
                message_text: `🔗 Detail lengkap: https://t.me/${botUsername}?start=stalk_${ids.roleId}_${ids.zoneId}`,
              },
            },
          ],
          { cache_time: 3 },
        )
        .catch(() => {});
      return;
    }

    const card = renderInlineCard(hit.data);
    await ctx
      .answerInlineQuery(
        [
          {
            type: 'article',
            id: 'card',
            title: `${hit.data.profile?.name ?? ids.roleId} · ${hit.data.profile?.rank?.fullName ?? 'Unranked'}`,
            description: `${hit.data.stats ? `WR ${hit.data.stats.winRate}% · ${hit.data.stats.totalMatches} match` : 'profil'}`,
            input_message_content: {
              message_text: `${card}\n\n🔗 <a href="https://t.me/${botUsername}?start=stalk_${ids.roleId}_${ids.zoneId}">Buka detail lengkap</a>`,
              parse_mode: 'HTML',
            },
          },
        ],
        { cache_time: 30 },
      )
      .catch(() => {});
  });
};

/** Pesan teks bebas: coba parse sebagai ID → stalk; jika tidak, balas menu. */
export const registerTextHandler = (bot) => {
  bot.on('message:text', async (ctx) => {
    const text = ctx.msg.text;
    if (text.startsWith('/')) return;

    const menuText = text.trim().toLowerCase();
    if (menuText === '🔍 stalk id') {
      await ctx.reply('Kirim ID player, contoh: <code>190512150 (2981)</code>', { parse_mode: 'HTML' });
      return;
    }
    if (menuText === '🏅 cek rank') {
      await ctx.reply('Kirim poin rank, contoh: <code>77</code>', { parse_mode: 'HTML' });
      return;
    }
    if (menuText === '📖 cara cari id') {
      await ctx.reply(texts.myid, { parse_mode: 'HTML' });
      return;
    }
    if (menuText === '❔ bantuan') {
      await ctx.reply(texts.help, { parse_mode: 'HTML' });
      return;
    }

    const ids = parseIds(text);
    if (ids) {
      await runStalk(ctx, ids);
      return;
    }

    const rankOnly = text.trim().match(/^\d{1,4}$/);
    if (rankOnly) {
      await ctx.reply(texts.rankCheck(Number(text.trim()), rankOf(Number(text.trim()))), { parse_mode: 'HTML' });
      return;
    }

    await ctx.reply(texts.invalidIds, { parse_mode: 'HTML' });
  });
};
