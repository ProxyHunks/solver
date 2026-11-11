import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { CaptchaSonic } from './captchasonic.js';
import { MemoryStore } from './store.js';
import { MockGateway } from './gateway.js';
import { SolveService } from './solve-service.js';
import { loadPricing } from './pricing.js';
import { createApp } from './server.js';

const envFile = fileURLToPath(new URL('../.env', import.meta.url));
if (existsSync(envFile)) process.loadEnvFile(envFile);

const env = process.env;
for (const name of ['CAPTCHASONIC_API_KEY', 'ADMIN_TOKEN', 'GATEWAY_WEBHOOK_SECRET']) {
  if (!env[name]) {
    console.error(`Missing ${name}. Set it in backend/.env or the process environment; see backend/.env.example`);
    process.exit(1);
  }
}
if (env.ADMIN_TOKEN.length < 24) {
  console.error('ADMIN_TOKEN must be at least 24 characters. Generate one with: openssl rand -hex 24');
  process.exit(1);
}

const upstream = new CaptchaSonic({ apiKey: env.CAPTCHASONIC_API_KEY });
const lowBalanceUsd = Number(env.UPSTREAM_LOW_BALANCE_USD || 10);

const alert = (msg) => console.error(`[ALERT] ${msg}`); // swap for a Telegram message to yourself

const store = new MemoryStore(); // replace with a Firestore/Postgres store before real money flows
const solver = new SolveService({
  store,
  upstream,
  pricing: loadPricing(),
  onAccountProblem: (e) => alert(`Upstream account problem: ${e.errorName || e.message}`),
});

// Watch your upstream credit so customers never hit an empty account.
async function checkUpstreamBalance() {
  try {
    const b = await upstream.getBalance();
    if (b.balance < lowBalanceUsd) alert(`Upstream balance low: $${b.balance}`);
  } catch (e) {
    alert(`Could not read upstream balance: ${e.message}`);
  }
}
setInterval(checkUpstreamBalance, 5 * 60 * 1000).unref();
checkUpstreamBalance();

const app = createApp({
  store,
  solver,
  upstream,
  gateway: new MockGateway({ webhookSecret: env.GATEWAY_WEBHOOK_SECRET }), // swap for the real gateway adapter
  config: {
    adminToken: env.ADMIN_TOKEN,
    botSecret: env.BOT_SECRET || null,
    lowBalanceUsd,
    adminUiDir: fileURLToPath(new URL('../../admin/dist', import.meta.url)),
    webUiDir: fileURLToPath(new URL('../../web/dist', import.meta.url)),
    trustProxy: env.TRUST_PROXY ? Number(env.TRUST_PROXY) : 0, // set TRUST_PROXY=1 on Heroku
    minTopupUsd: 5,
    maxTopupUsd: 1000,
    // PLACEHOLDER coin list: choose networks your gateway supports with low fees.
    coins: [
      { coin: 'USDT', network: 'TRC20' },
      { coin: 'USDC', network: 'POLYGON' },
    ],
  },
});

const port = Number(env.PORT || 3000);
app.listen(port, () => console.log(`Solvr backend on :${port}  (website at /, admin dashboard at /admin)`));
