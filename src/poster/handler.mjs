/**
 * Handler poster: render kartu HD & kirim sebagai foto.
 * Render berjalan di luar event loop Telegram; progress di-update via pesan teks.
 */
import { renderPoster } from './render.mjs';
import { InputFile } from 'grammy';

const MAX_PHOTOS_PER_USER = 3; // cooldown sederhana: timestamp terakhir per user
const lastRender = new Map();
const COOLDOWN_MS = 60 * 1000;

export const handlePoster = async (ctx, { roleId, zoneId, result }) => {
  const userId = ctx.from?.id ?? 0;
  const now = Date.now();
  const last = lastRender.get(userId) ?? 0;
  const waitLeft = Math.ceil((last + COOLDOWN_MS - now) / 1000);
  if (waitLeft > 0) {
    await ctx.reply(`🖼️ Tunggu ${waitLeft}s lagi sebelum render poster berikutnya.`, { parse_mode: 'HTML' });
    return;
  }
  lastRender.set(userId, now);

  const progressMsg = await ctx.reply('🖼️ Merender poster… (5–30 detik untuk akun baru)', {
    parse_mode: 'HTML',
  });

  try {
    const { buffer } = await renderPoster(result, {
      maxSkins: 50,
      onProgress: (p) => {
        // update tiap tahap utama saja
        if (p.startsWith('meta hero') || p === 'merender') {
          ctx.api.raw
            .editMessageText({ chat_id: ctx.chat.id, message_id: progressMsg.message_id, text: `🖼️ ${p}…`, parse_mode: 'HTML' })
            .catch(() => {});
        }
      },
    });

    // Bot API lokal ini tidak punya sendPhoto di ctx.api — pakai ctx.api.sendPhoto bila ada,
    // jika tidak fallback ke raw dengan InputFile.
    const photo = new InputFile(buffer, `poster-${roleId}.png`);
    const caption =
      `🖼️ <b>Poster ${result.profile?.name ?? roleId}</b> · ID <code>${roleId} (${zoneId})</code>\n` +
      `Sumber artwork: mlbbdex.com · Rank tertinggi sesuai in-game`;
    if (typeof ctx.api.sendPhoto === 'function') {
      await ctx.api.sendPhoto(ctx.chat.id, photo, {
        caption,
        parse_mode: 'HTML',
        link_preview_options: { is_disabled: true },
        reply_parameters: { message_id: progressMsg.message_id, allow_sending_without_reply: true },
      });
    } else {
      await ctx.api.raw.sendPhoto({
        chat_id: ctx.chat.id,
        photo,
        caption,
        parse_mode: 'HTML',
        link_preview_options: { is_disabled: true },
        reply_parameters: { message_id: progressMsg.message_id, allow_sending_without_reply: true },
      });
    }
    // hapus pesan progress setelah foto terkirim
    await ctx.api.raw
      .deleteMessage({ chat_id: ctx.chat.id, message_id: progressMsg.message_id })
      .catch(() => {});
  } catch (error) {
    console.error('[poster] gagal render:', error.message);
    await ctx.api.raw
      .editMessageText({
        chat_id: ctx.chat.id,
        message_id: progressMsg.message_id,
        text: '❌ Gagal merender poster. Coba lagi nanti.',
        parse_mode: 'HTML',
      })
      .catch(() => {});
  }
};
