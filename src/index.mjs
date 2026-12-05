import { Bot, GrammyError, HttpError } from 'grammy';
import { config } from './config.mjs';
import { store } from './db.mjs';
import { logger } from './middleware/logger.mjs';
import { access } from './middleware/access.mjs';
import { rateLimit } from './middleware/ratelimit.mjs';
import { registerCommands, registerCallbacks, registerTextHandler, registerInline } from './handlers/bot.mjs';
import { registerOwner } from './handlers/owner.mjs';
import { startWatcher } from './jobs/watcher.mjs';

const bot = new Bot(config.botToken);

bot.use(logger());
bot.use(access());
bot.use(rateLimit());
bot.use((ctx, next) => {
  const userId = ctx.from?.id;
  if (userId && userId !== config.adminId && store.isBlocked(userId)) return;
  return next();
});

registerOwner(bot);
registerCommands(bot);
registerCallbacks(bot);
registerInline(bot);
registerTextHandler(bot);

bot.catch((err) => {
  const ctx = err.ctx;
  console.error(`[error] update ${ctx.update.update_id}:`, err.error);
  if (err.error instanceof GrammyError) {
    console.error('[error] GrammyError saat memanggil API:', err.error.description, 'code:', err.error.error_code);
  } else if (err.error instanceof HttpError) {
    console.error('[error] HttpError:', err.error);
  }
  if (config.adminId) {
    ctx.api
      .sendMessage(
        config.adminId,
        `⚠️ Error di bot:\n<code>${String(err.error?.message ?? err.error).replace(/</g, '&lt;').slice(0, 500)}</code>`,
        { parse_mode: 'HTML' },
      )
      .catch(() => {});
  }
});

const commands = [
  { command: 'start', description: 'Mulai & petunjuk' },
  { command: 'stalk', description: 'Stalk profil + statistik player' },
  { command: 'stats', description: 'Statistik detail player' },
  { command: 'compare', description: 'Bandingkan 2 player' },
  { command: 'watch', description: 'Pantau perubahan rank player' },
  { command: 'rank', description: 'Cek nama rank dari poin (offline)' },
  { command: 'myid', description: 'Cara mencari Game ID kamu' },
  { command: 'ping', description: 'Status bot' },
  { command: 'help', description: 'Bantuan lengkap' },
];

const adminCommands = [
  { command: 'owner', description: 'Panel owner (statistik, user, broadcast)' },
];

const main = async () => {
  let me = null;
  for (let attempt = 1; attempt <= 5; attempt += 1) {
    try {
      me = await bot.api.getMe();
      break;
    } catch (error) {
      console.error(`[boot] getMe percobaan ${attempt} gagal: ${error.message}`);
      if (attempt === 5) throw error;
      await new Promise((resolve) => setTimeout(resolve, attempt * 2000));
    }
  }
  console.log(`[boot] bot @${me.username} (id ${me.id}) siap · node ${process.version} · mode ${config.accessMode}`);
  await bot.api.setMyCommands(commands).catch((e) => console.error('[boot] setMyCommands gagal:', e.message));
  if (config.adminId) {
    await bot.api
      .setMyCommands(adminCommands, { scope: { type: 'chat', chat_id: config.adminId } })
      .catch((e) => console.error('[boot] setMyCommands admin gagal:', e.message));
  }
  startWatcher(bot);
  await bot.start({
    onStart: () => console.log('[boot] long polling dimulai'),
    allowed_updates: ['message', 'callback_query', 'inline_query'],
  });
};

const shutdown = async (signal) => {
  console.log(`[boot] ${signal} diterima, mematikan bot…`);
  await bot.stop();
  process.exit(0);
};
process.once('SIGINT', () => shutdown('SIGINT'));
process.once('SIGTERM', () => shutdown('SIGTERM'));

main().catch((error) => {
  console.error('[fatal] bot gagal start:', error);
  process.exit(1);
});
