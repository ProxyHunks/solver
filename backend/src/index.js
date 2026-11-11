import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { initializeApp, cert } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { CaptchaSonic } from './captchasonic.js';
import { FirestoreStore } from './firestore-store.js';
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

async function start() {
  const backendDir = fileURLToPath(new URL('../', import.meta.url));
  const credentialsPath = resolve(backendDir, env.FIREBASE_SERVICE_ACCOUNT_PATH || 'googleservicekey.json');
  if (!existsSync(credentialsPath)) {
    throw new Error(`Firebase service account not found at ${credentialsPath}; set FIREBASE_SERVICE_ACCOUNT_PATH`);
  }
  const serviceAccount = JSON.parse(readFileSync(credentialsPath, 'utf8'));
  const firebaseApp = initializeApp({ credential: cert(serviceAccount) });
  const firebaseAuth = getAuth(firebaseApp);
  const store = new FirestoreStore(getFirestore(firebaseApp));
  const lowBalanceUsd = Number(env.UPSTREAM_LOW_BALANCE_USD || 10);
  const config = {
    adminToken: env.ADMIN_TOKEN,
    botSecret: env.BOT_SECRET || null,
    lowBalanceUsd,
    adminUiDir: fileURLToPath(new URL('../../admin/dist', import.meta.url)),
    webUiDir: fileURLToPath(new URL('../../web/dist', import.meta.url)),
    trustProxy: env.TRUST_PROXY ? Number(env.TRUST_PROXY) : 0,
    minTopupUsd: 5,
    maxTopupUsd: 1000,
    coins: [
      { coin: 'USDT', network: 'TRC20' },
      { coin: 'USDC', network: 'POLYGON' },
    ],
  };
  const settings = await store.getSettings({
    per1kUsd: Object.fromEntries(Object.entries(loadPricing()).map(([kind, micros]) => [kind, micros / 1000])),
    minTopupUsd: config.minTopupUsd,
    maxTopupUsd: config.maxTopupUsd,
  });
  config.minTopupUsd = settings.minTopupUsd;
  config.maxTopupUsd = settings.maxTopupUsd;

  const upstream = new CaptchaSonic({ apiKey: env.CAPTCHASONIC_API_KEY });
  const alert = (msg) => console.error(`[ALERT] ${msg}`);
  const pricing = { ...loadPricing() };
  for (const [kind, usdPer1k] of Object.entries(settings.per1kUsd)) pricing[kind] = Math.round(usdPer1k * 1000);
  const solver = new SolveService({
    store,
    upstream,
    pricing,
    onAccountProblem: (e) => alert(`Upstream account problem: ${e.errorName || e.message}`),
  });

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
    firebaseAuth,
    gateway: new MockGateway({ webhookSecret: env.GATEWAY_WEBHOOK_SECRET }),
    config,
  });
  const port = Number(env.PORT || 3000);
  app.listen(port, () => console.log(`Solvr backend on :${port}  (website at /, admin dashboard at /admin)`));
}

start().catch((error) => {
  console.error(`Backend startup failed: ${error.message}`);
  process.exitCode = 1;
});
