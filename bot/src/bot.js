// Telegram front end: account, balance, crypto top-ups and text-captcha solving by photo.
import { Telegraf, Markup } from 'telegraf';
import { makeApi, BackendError } from './api.js';

const { TELEGRAM_BOT_TOKEN, API_URL, BOT_SECRET } = process.env;
for (const [k, v] of Object.entries({ TELEGRAM_BOT_TOKEN, API_URL, BOT_SECRET })) {
  if (!v) { console.error(`Missing ${k}. See .env.example`); process.exit(1); }
}

const api = makeApi({ baseUrl: API_URL, botSecret: BOT_SECRET });
const bot = new Telegraf(TELEGRAM_BOT_TOKEN);

const usd = (n) => `$${Number(n).toFixed(3)}`;
const esc = (s) => String(s).replace(/[_*[\]()~`>#+\-=|{}.!\\]/g, '\\$&'); // MarkdownV2
const tgId = (ctx) => ctx.from.id;

const menu = Markup.inlineKeyboard([
  [Markup.button.callback('Top up', 'topup'), Markup.button.callback('Balance', 'balance')],
  [Markup.button.callback('My API key', 'key'), Markup.button.callback('How it works', 'help')],
]);

const HELP =
  'Send me a photo of a text captcha and I will reply with the text.\n\n' +
  '• Each successful solve is charged to your balance. Failed solves are refunded.\n' +
  '• Top up with crypto (stablecoins).\n' +
  '• Use "My API key" for the Chrome extension or the API.';

// Turns backend errors into messages a customer can act on.
async function guarded(ctx, fn) {
  try {
    await fn();
  } catch (e) {
    if (e instanceof BackendError) {
      const hint = e.code === 'insufficient_balance' ? ' Tap Top up to add funds.' : '';
      await ctx.reply(`${e.message}${hint}`);
    } else {
      console.error(e);
      await ctx.reply('Something went wrong. Please try again in a moment.');
    }
  }
}

const showBalance = (ctx) => guarded(ctx, async () => {
  const b = await api.balance(tgId(ctx));
  await ctx.reply(`Your balance: ${usd(b.balanceUsd)}`, menu);
});

bot.start((ctx) => guarded(ctx, async () => {
  const b = await api.balance(tgId(ctx));
  await ctx.reply(`Welcome to Solvr.\nBalance: ${usd(b.balanceUsd)}\n\n${HELP}`, menu);
}));
bot.help((ctx) => ctx.reply(HELP, menu));
bot.command('balance', showBalance);
bot.action('balance', async (ctx) => { await ctx.answerCbQuery(); await showBalance(ctx); });
bot.action('help', async (ctx) => { await ctx.answerCbQuery(); await ctx.reply(HELP, menu); });

// ---- API key ----
bot.action('key', async (ctx) => {
  await ctx.answerCbQuery();
  await ctx.reply(
    'Creating a new key replaces your current one, and anything using the old key stops working. Continue?',
    Markup.inlineKeyboard([[Markup.button.callback('Create new key', 'key-confirm'), Markup.button.callback('Cancel', 'help')]]),
  );
});
bot.action('key-confirm', async (ctx) => {
  await ctx.answerCbQuery();
  await guarded(ctx, async () => {
    const { apiKey } = await api.rotateKey(tgId(ctx));
    await ctx.reply(`Your new API key (shown once, tap to copy):\n\n\`${apiKey}\``, { parse_mode: 'MarkdownV2' });
  });
});

// ---- top-up: amount -> coin -> address ----
bot.action('topup', async (ctx) => {
  await ctx.answerCbQuery();
  await guarded(ctx, async () => {
    const o = await api.options(tgId(ctx));
    const amounts = [o.minTopupUsd, 10, 25, 50].filter((v, i, a) => a.indexOf(v) === i && v >= o.minTopupUsd).slice(0, 4);
    await ctx.reply(
      `Choose an amount in USD (minimum $${o.minTopupUsd}).`,
      Markup.inlineKeyboard([amounts.map((a) => Markup.button.callback(`$${a}`, `amt:${a}`))]),
    );
  });
});

bot.action(/^amt:(\d+)$/, async (ctx) => {
  await ctx.answerCbQuery();
  const amount = Number(ctx.match[1]);
  await guarded(ctx, async () => {
    const o = await api.options(tgId(ctx));
    await ctx.reply(
      'Which coin and network? Send only this coin on this network, or the payment can be lost.',
      Markup.inlineKeyboard(o.coins.map((c) => [Markup.button.callback(`${c.coin} on ${c.network}`, `pay:${amount}:${c.coin}:${c.network}`)])),
    );
  });
});

const watching = new Set();
// Checks the invoice every 20 seconds for up to 35 minutes and tells the user when it settles.
function watchTopup(ctx, invoiceId) {
  if (watching.has(invoiceId)) return;
  watching.add(invoiceId);
  const id = tgId(ctx);
  const until = Date.now() + 35 * 60 * 1000;
  const timer = setInterval(async () => {
    try {
      const s = await api.topupStatus(id, invoiceId);
      if (s.status === 'paid') {
        const b = await api.balance(id);
        await ctx.telegram.sendMessage(id, `Payment confirmed. New balance: ${usd(b.balanceUsd)}`);
      } else if (['expired', 'failed', 'underpaid'].includes(s.status)) {
        await ctx.telegram.sendMessage(id, `That top-up ${s.status === 'underpaid' ? 'was below the minimum amount' : s.status}. Start a new one with Top up.`);
      } else if (Date.now() < until) return;
    } catch (e) {
      if (Date.now() < until) return;
    }
    clearInterval(timer);
    watching.delete(invoiceId);
  }, 20_000);
}

bot.action(/^pay:(\d+):([A-Z0-9]+):([A-Z0-9]+)$/, async (ctx) => {
  await ctx.answerCbQuery();
  const [, amount, coin, network] = ctx.match;
  await guarded(ctx, async () => {
    const inv = await api.createTopup(tgId(ctx), { amountUsd: Number(amount), coin, network });
    const mins = Math.max(1, Math.round((inv.expiresAt - Date.now()) / 60000));
    await ctx.reply(
      `Send exactly ${esc(inv.amountCrypto)} ${esc(inv.coin)} on ${esc(inv.network)} to:\n\n\`${inv.address}\`\n\nThis address works for about ${mins} minutes\\. I will message you when the payment is confirmed\\.`,
      { parse_mode: 'MarkdownV2' },
    );
    watchTopup(ctx, inv.invoiceId);
  });
});

// ---- solve a text captcha from a photo ----
bot.on('photo', (ctx) => guarded(ctx, async () => {
  const photo = ctx.message.photo.at(-1); // largest size
  if (photo.file_size && photo.file_size > 2_000_000) {
    return void ctx.reply('That image is too large. Send a smaller screenshot of just the captcha.');
  }
  const link = await ctx.telegram.getFileLink(photo.file_id);
  const img = Buffer.from(await (await fetch(link)).arrayBuffer());
  await ctx.sendChatAction('typing');
  const out = await api.solveOcr(tgId(ctx), img.toString('base64'));
  const text = Array.isArray(out.answers) ? out.answers[0] : null;
  if (!text) return void ctx.reply('I could not read that captcha. You were not charged.');
  await ctx.reply(`\`${text}\`\nCharged ${usd(out.chargedUsd)} · balance ${usd(out.balanceUsd)}`, { parse_mode: 'Markdown' });
}));

bot.catch((err) => console.error('Bot error', err));
bot.launch().then(() => console.log('Solvr bot is running'));
process.once('SIGINT', () => bot.stop('SIGINT'));
process.once('SIGTERM', () => bot.stop('SIGTERM'));
