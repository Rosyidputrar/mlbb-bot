import { config } from '../config.mjs';

const WINDOW_MS = 60 * 1000;
const MAX_PER_WINDOW = 5;

const buckets = new Map();

/** Rate limit sederhana: 5 query stalking / menit / user. Admin kebal. */
export const rateLimit = () => (ctx, next) => {
  const userId = ctx.from?.id;
  if (!userId || userId === config.adminId) return next();

  const now = Date.now();
  let bucket = buckets.get(userId);
  if (!bucket || now > bucket.resetAt) {
    bucket = { count: 0, resetAt: now + WINDOW_MS };
    buckets.set(userId, bucket);
  }

  // hanya hitung query stalking (perintah / teks berisi ID), bukan tombol navigasi
  const isStalkQuery =
    ctx.callbackQuery?.data?.startsWith('r:') ||
    (ctx.msg?.text && !ctx.msg.text.startsWith('/start') && !ctx.msg.text.startsWith('/help'));
  if (!isStalkQuery) return next();

  bucket.count += 1;
  if (bucket.count > MAX_PER_WINDOW) {
    const wait = Math.ceil((bucket.resetAt - now) / 1000);
    ctx.reply(`🐌 Pelan-pelan… batas 5 query/menit. Sisa cooldown ${wait} detik.`).catch(() => {});
    return;
  }
  return next();
};
