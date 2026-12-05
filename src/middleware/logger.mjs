import { store } from '../db.mjs';

/** Log ringkas tiap update: user, jenis, isi singkat + catat user ke DB. */
export const logger = () => (ctx, next) => {
  const start = Date.now();
  const userId = ctx.from?.id;
  const firstName = ctx.from?.first_name;
  if (userId) store.userTouch(userId, firstName);
  const who = `${firstName ?? '?'}(${userId ?? '?'})`;
  const what = ctx.callbackQuery?.data
    ? `cb:${ctx.callbackQuery.data}`
    : ctx.msg?.text
      ? `text:${String(ctx.msg.text).slice(0, 40)}`
      : 'update';
  return next().finally(() => {
    console.log(`[${new Date().toISOString()}] ${who} ${what} (${Date.now() - start}ms)`);
  });
};
