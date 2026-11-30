/**
 * Pengirim pesan pintar (API 10.1+ Rich Messages dengan fallback HTML biasa).
 *
 * Strategi: coba sendRichMessage/editMessageText(rich_message) sekali.
 * Jika API menolak (client/bot API belum dukung), tandai RICH_UNSUPPORTED
 * dan semua pengiriman berikutnya langsung pakai HTML klasik.
 */
const state = {
  richSupported: process.env.MLBB_NO_RICH !== '1', // bisa dimatikan via env untuk debugging
  probed: false,
};

export const richSupported = () => state.richSupported;

const isRichUnsupportedError = (error) => {
  const description = String(error?.description ?? error?.message ?? '');
  return (
    description.includes('unknown field') ||
    description.includes('unsupported') ||
    description.includes("doesn't support") ||
    description.includes('can\'t parse') ||
    description.includes('Bad Request: rich_message') ||
    description.includes('method sendRichMessage not found') ||
    description.includes('method is not available')
  );
};

const markUnsupported = () => {
  if (!state.probed) {
    state.richSupported = false;
    state.probed = true;
    console.log('[rich] server/client tidak mendukung Rich Messages → mode HTML klasik');
  }
};

/** Kirim rich message baru; fallback ke sendMessage HTML. */
export const sendRich = async (ctx, { html, richHtml, replyMarkup, replyToMessageId, ephemeralParams }) => {
  const fallbackOptions = {
    parse_mode: 'HTML',
    link_preview_options: { is_disabled: true },
    reply_markup: replyMarkup,
    ...(replyToMessageId ? { reply_parameters: { message_id: replyToMessageId, allow_sending_without_reply: true } } : {}),
    ...(ephemeralParams ? { ephemeral_message_parameters: ephemeralParams } : {}),
  };

  if (state.richSupported && richHtml) {
    try {
      const params = {
        chat_id: ctx.chat.id,
        rich_message: { html: richHtml },
        reply_markup: replyMarkup,
        ...(replyToMessageId ? { reply_parameters: { message_id: replyToMessageId, allow_sending_without_reply: true } } : {}),
        ...(ephemeralParams ? { ephemeral_message_parameters: ephemeralParams } : {}),
      };
      const msg = await ctx.api.raw.sendRichMessage(params);
      state.probed = true;
      return msg;
    } catch (error) {
      if (!isRichUnsupportedError(error)) throw error;
      markUnsupported();
    }
  }
  return ctx.api.sendMessage(ctx.chat.id, html, fallbackOptions);
};

/** Edit pesan menjadi rich; fallback ke editMessageText HTML. */
export const editRich = async (ctx, messageId, { html, richHtml, replyMarkup }) => {
  if (state.richSupported && richHtml) {
    try {
      const msg = await ctx.api.raw.editMessageText({
        chat_id: ctx.chat.id,
        message_id: messageId,
        rich_message: { html: richHtml },
        reply_markup: replyMarkup,
      });
      state.probed = true;
      return msg;
    } catch (error) {
      if (!isRichUnsupportedError(error)) {
        // "message is not modified" dsb → teruskan agar caller bisa fallback sendiri
        throw error;
      }
      markUnsupported();
    }
  }
  return ctx.api.editMessageText(ctx.chat.id, messageId, html, {
    parse_mode: 'HTML',
    link_preview_options: { is_disabled: true },
    reply_markup: replyMarkup,
  });
};
