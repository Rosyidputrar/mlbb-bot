import { config } from '../config.mjs';
import { texts } from '../ui/texts.mjs';

/** Mode privat: hanya ADMIN_ID yang dilayani. */
export const access = () => (ctx, next) => {
  if (config.accessMode !== 'private') return next();
  if (ctx.from?.id === config.adminId) return next();
  ctx.reply(texts.privateOnly).catch(() => {});
};
