/** Log ringkas tiap update: user, jenis, isi singkat. */
export const logger = () => (ctx, next) => {
  const start = Date.now();
  const who = `${ctx.from?.first_name ?? '?'}(${ctx.from?.id ?? '?'})`;
  const what = ctx.callbackQuery?.data
    ? `cb:${ctx.callbackQuery.data}`
    : ctx.msg?.text
      ? `text:${String(ctx.msg.text).slice(0, 40)}`
      : 'update';
  return next().finally(() => {
    console.log(`[${new Date().toISOString()}] ${who} ${what} (${Date.now() - start}ms)`);
  });
};
