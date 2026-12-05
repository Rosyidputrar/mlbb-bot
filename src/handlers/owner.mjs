import { config } from '../config.mjs';
import { store } from '../db.mjs';
import { stats } from '../stats.mjs';
import { queue } from '../queue.mjs';
import { cache } from '../cache.mjs';
import { breaker } from '../breaker.mjs';
import { ownerMenuKb, ownerUsersKb, ownerBcastConfirmKb, ownerBcastRunningKb, btn } from '../ui/keyboards.mjs';

const OWNER_ONLY = '🔒 Khusus owner bot.';
const USERS_PER_PAGE = 8;
const BCAST_GAP_MS = 300; // jeda antar pesan: aman dari flood-limit Telegram
const BCAST_MAX_USERS = 500; // batas pengaman; bot saat ini jauh di bawah ini

const fmtDate = (ms) => {
  if (!ms) return '—';
  const d = new Date(ms);
  const pad = (x) => String(x).padStart(2, '0');
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

const fmtUptime = (s) => `${Math.floor(s / 3600)}j ${Math.floor((s % 3600) / 60)}m`;

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** --- Render halaman-halaman panel --- */

const menuPage = () =>
  `👑 <b>Panel Owner</b>\n\nPilih menu di bawah — tampilan akan diganti di pesan ini.`;

const statsPage = () => {
  const s = stats.summary();
  const totalUsers = store.userCount();
  const active7d = store.userActiveCount(Date.now() - 7 * 86400 * 1000);
  const blocked = store.blockedList().length;
  const state = breaker.state;
  const recent = store
    .usageRecent(7)
    .map((u) => `${u.day}: ${u.kind} ×${u.count}`)
    .join('\n');
  return (
    `📊 <b>Statistik Bot</b>\n\n` +
    `<b>Pemakaian</b>\n` +
    `uptime: ${fmtUptime(s.uptimeSeconds)}\n` +
    `stalk: ${s.stalkRequests} · compare: ${s.compareRequests} · inline: ${s.inlineQueries}\n` +
    `cache hit: ${s.cacheHits}/${s.cacheHits + s.cacheMisses} (${s.cacheHitRate}%)\n` +
    `refresh: ${s.refreshRequests} · busy reject: ${s.busyRejections}\n` +
    `error Moonton: ${s.moontonErrors}\n\n` +
    `<b>Pengguna</b>\n` +
    `tercatat: ${totalUsers} · aktif 7 hari: ${active7d} · diblokir: ${blocked}\n\n` +
    `<b>Kesehatan</b>\n` +
    `antrean: ${queue.pendingCount} job · cache: ${cache.size} entri\n` +
    `moonton: ${state === 'closed' ? '🟢 OK' : state === 'half-open' ? '🟡 tes' : '🔴 down'}\n` +
    `node: ${process.version}\n\n` +
    `<b>Aktivitas harian (terbaru)</b>\n<code>${recent || '(kosong)'}</code>`
  );
};

const usersPage = (offset) => {
  const all = store.userAll();
  const total = all.length;
  const page = all.slice(offset, offset + USERS_PER_PAGE);
  const lines = page.map((u, i) => {
    const active = Date.now() - u.last_seen < 7 * 86400 * 1000 ? '🟢' : '⚪';
    return `${active} <b>${esc(u.first_name)}</b> <code>${u.user_id}</code>\n     stalk ${u.stalk_count}× · lihat ${fmtDate(u.last_seen)}`;
  });
  const shown = page.length ? `Menampilkan ${offset + 1}–${offset + page.length} dari ${total}` : 'Belum ada pengguna tercatat.';
  const body = lines.length ? `${lines.join('\n\n')}\n\n` : '';
  return `👥 <b>Pengguna Bot</b>\n\n${body}<i>${shown} · 🟢 aktif &lt;7 hari</i>`;
};

const topPage = () => {
  const top = store.userTop(10);
  const medals = ['🥇', '🥈', '🥉'];
  const lines = top.map(
    (u, i) => `${medals[i] ?? `${i + 1}.`} <b>${esc(u.first_name)}</b> — ${u.stalk_count}× stalk`,
  );
  return `🏆 <b>Pengguna Paling Aktif</b>\n\n${lines.join('\n') || 'Belum ada data.'}`;
};

const blockedPage = () => {
  const list = store.blockedList();
  const lines = list.map((b) => `🚫 <code>${b.user_id}</code> — diblokir ${fmtDate(b.at)}`);
  return (
    `🚫 <b>Pengguna Diblokir</b>\n\n` +
    `${lines.join('\n') || 'Tidak ada.'}\n\n` +
    `Blokir: <code>/block &lt;userId&gt;</code>\n` +
    `Buka: <code>/unblock &lt;userId&gt;</code>`
  );
};

/** --- Broadcast --- */

/** Peta broadcast aktif: userId admin → { cancelled } (maks 1 admin, tapi aman). */
const bcastRuns = new Map();

const runBroadcast = async (ctx, sourceChatId, baseMsg) => {
  const run = { cancelled: false };
  bcastRuns.set(ctx.from.id, run);
  const targets = store.userAll().filter((u) => u.user_id !== config.adminId);
  let sent = 0;
  let failed = 0;
  for (const u of targets) {
    if (run.cancelled) break;
    if (store.isBlocked(u.user_id)) continue;
    try {
      await ctx.api.copyMessage(u.user_id, sourceChatId, baseMsg.message_id);
      sent += 1;
    } catch (error) {
      failed += 1;
      // user blokir bot / deactivated → tandai: 403 "bot was blocked by the user"
      const desc = String(error?.description ?? error?.message ?? '');
      if (/bot was blocked|chat not found|deactivated/.test(desc)) {
        store.blockUser(u.user_id); // tidak akan dilayani lagi; tampil di daftar diblokir
      }
    }
    await ctx.api
      .editMessageText(ctx.chat.id, ctx.msg.message_id, `📣 Mengirim… ${sent}/${targets.length} (gagal: ${failed})`, {
        parse_mode: 'HTML',
        reply_markup: ownerBcastRunningKb(),
      })
      .catch(() => {});
    await new Promise((r) => setTimeout(r, BCAST_GAP_MS));
  }
  bcastRuns.delete(ctx.from.id);
  return { sent, failed, skipped: targets.length - sent - failed };
};

/** --- Registrasi perintah & callback --- */

export const registerOwner = (bot) => {
  bot.command('owner', async (ctx) => {
    if (ctx.from?.id !== config.adminId) {
      await ctx.reply(OWNER_ONLY, { parse_mode: 'HTML' });
      return;
    }
    await ctx.reply(menuPage(), { parse_mode: 'HTML', reply_markup: ownerMenuKb() });
  });

  bot.command('unblock', async (ctx) => {
    if (ctx.from?.id !== config.adminId) return;
    const userId = Number(String(ctx.match ?? '').trim());
    if (!Number.isSafeInteger(userId) || userId <= 0) {
      await ctx.reply('Pakai: /unblock <userId>');
      return;
    }
    const ok = store.unblockUser(userId);
    await ctx.reply(ok ? `✅ User ${userId} dibuka blokirnya.` : `User ${userId} tidak ada di daftar blokir.`);
  });

  bot.on('callback_query:data', async (ctx, next) => {
    const parts = (ctx.callbackQuery.data ?? '').split(':');
    if (parts[0] !== 'ow') return next();
    if (ctx.from?.id !== config.adminId) {
      await ctx.answerCallbackQuery({ text: OWNER_ONLY, show_alert: true });
      return;
    }

    const edit = async (html, kb) =>
      ctx.api.editMessageText(ctx.chat.id, ctx.msg.message_id, html, {
        parse_mode: 'HTML',
        reply_markup: kb,
      });

    switch (parts[1]) {
      case 'menu': {
        await ctx.answerCallbackQuery();
        await edit(menuPage(), ownerMenuKb()).catch(() => {});
        return;
      }
      case 'stats': {
        await ctx.answerCallbackQuery();
        await edit(statsPage(), ownerMenuKb()).catch(() => {});
        return;
      }
      case 'users': {
        await ctx.answerCallbackQuery();
        const offset = Number(parts[2]) || 0;
        const total = store.userCount();
        const hasMore = offset + USERS_PER_PAGE < total;
        await edit(usersPage(offset), ownerUsersKb(offset, hasMore, offset > 0, USERS_PER_PAGE)).catch(() => {});
        return;
      }
      case 'top': {
        await ctx.answerCallbackQuery();
        await edit(topPage(), ownerMenuKb()).catch(() => {});
        return;
      }
      case 'blocked': {
        await ctx.answerCallbackQuery();
        await edit(blockedPage(), ownerMenuKb()).catch(() => {});
        return;
      }
      case 'bcast': {
        // ow:bcast → minta reply pesan sumber; ow:bcast:go → kirim; ow:bcast:cancel → batalkan
        if (parts.length === 2) {
          await ctx.answerCallbackQuery();
          await edit(
            `📣 <b>Broadcast</b>\n\nBalas (reply) pesan yang mau dikirim dengan:\n<code>/bcast</code>\n\n` +
              `Pesan akan diteruskan (copy) ke semua pengguna tercatat, satu per satu dengan jeda — aman dari flood limit.`,
            ownerMenuKb(),
          ).catch(() => {});
          return;
        }
        if (parts[2] === 'go') {
          await ctx.answerCallbackQuery();
          const pending = bcastRuns.get(ctx.from.id);
          if (!pending?.preview) {
            await edit('⚠️ Tidak ada broadcast yang menunggu konfirmasi.', ownerMenuKb()).catch(() => {});
            return;
          }
          const { sourceChatId, baseMsg } = pending;
          bcastRuns.delete(ctx.from.id);
          await ctx.api
            .editMessageText(
              ctx.chat.id,
              ctx.msg.message_id,
              `📣 Mengirim… 0/${store.userCount()}`,
              { parse_mode: 'HTML', reply_markup: ownerBcastRunningKb() },
            )
            .catch(() => {});
          const res = await runBroadcast(ctx, sourceChatId, baseMsg);
          await ctx.api
            .editMessageText(
              ctx.chat.id,
              ctx.msg.message_id,
              `📣 <b>Broadcast selesai</b>\n\nterkirim: ${res.sent}\ngagal: ${res.failed}`,
              { parse_mode: 'HTML' },
            )
            .catch(() => {});
          return;
        }
        if (parts[2] === 'cancel') {
          const run = bcastRuns.get(ctx.from.id);
          if (run) run.cancelled = true;
          await ctx.answerCallbackQuery({ text: '🛑 Dibatalkan' });
          return;
        }
        return;
      }
      case 'close': {
        await ctx.answerCallbackQuery();
        await ctx.api.deleteMessage(ctx.chat.id, ctx.msg.message_id).catch(() => {});
        return;
      }
      default:
        await ctx.answerCallbackQuery({ text: 'Menu tidak dikenal' });
        return;
    }
  });

  // /bcast: dipakai sebagai REPLY ke pesan sumber → tampilkan preview + minta konfirmasi
  bot.command('bcast', async (ctx) => {
    if (ctx.from?.id !== config.adminId) return;
    if (!ctx.msg?.reply_to_message) {
      await ctx.reply('Balas (reply) pesan yang mau dikirim dengan perintah <code>/bcast</code>', {
        parse_mode: 'HTML',
      });
      return;
    }
    const baseMsg = ctx.msg.reply_to_message;
    const total = store.userCount();
    if (!total) {
      await ctx.reply('Belum ada pengguna tercatat.');
      return;
    }
    bcastRuns.set(ctx.from.id, { preview: true, sourceChatId: ctx.chat.id, baseMsg });
    const previewNote = baseMsg.text
      ? `💬 "${baseMsg.text.slice(0, 120)}${baseMsg.text.length > 120 ? '…' : ''}"`
      : baseMsg.caption
        ? `📷 media: "${baseMsg.caption.slice(0, 100)}${baseMsg.caption.length > 100 ? '…' : ''}"`
        : baseMsg.photo
          ? '📷 foto'
          : baseMsg.sticker
            ? '🎭 sticker'
            : '📎 media';
    await ctx.reply(
      `📣 <b>Konfirmasi Broadcast</b>\n\nPesan: <i>${esc(previewNote)}</i>\nTarget: ${total} pengguna tercatat\n\n` +
        `Pesan diteruskan sebagai <b>copy</b> (tanpa "diteruskan dari"). Lanjut?`,
      { parse_mode: 'HTML', reply_markup: ownerBcastConfirmKb() },
    );
  });
};
