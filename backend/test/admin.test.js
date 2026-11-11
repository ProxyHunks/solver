import test from 'node:test';
import assert from 'node:assert/strict';
import { CaptchaSonic } from '../src/captchasonic.js';
import { MemoryStore } from '../src/store.js';
import { MockGateway } from '../src/gateway.js';
import { SolveService } from '../src/solve-service.js';
import { createApp } from '../src/server.js';
import { DEFAULT_PRICING } from '../src/pricing.js';
import { usdToMicros } from '../src/money.js';
import { fakeUpstream, B64 } from './helpers.js';

const ADMIN = 'admin-token-for-tests-1234567';
const BOT = 'bot-secret-for-tests';

async function boot() {
  const f = fakeUpstream({
    '/createTask': () => ({ json: { code: 200, answers: ['AB12'] } }),
    '/balance': () => ({ json: { status: 'ok', balance: 42.5, plan: { planType: 'payg' } } }),
  });
  const store = new MemoryStore();
  const upstream = new CaptchaSonic({ apiKey: 'sonic_test', fetchImpl: f.fetchImpl, sleep: async () => {} });
  const solver = new SolveService({ store, upstream, pricing: { ...DEFAULT_PRICING }, sleep: async () => {} });
  const app = createApp({
    store, solver, upstream, gateway: new MockGateway({ webhookSecret: 'w' }),
    config: { adminToken: ADMIN, botSecret: BOT, minTopupUsd: 5, maxTopupUsd: 1000, coins: [{ coin: 'USDT', network: 'TRC20' }] },
  });
  const server = app.listen(0);
  const base = `http://127.0.0.1:${server.address().port}`;
  const req = async (method, path, body, headers = {}) => {
    const r = await fetch(base + path, {
      method, headers: { 'Content-Type': 'application/json', ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: r.status, body: await r.json() };
  };
  const admin = (method, path, body) => req(method, path, body, { Authorization: `Bearer ${ADMIN}` });
  return { store, req, admin, close: () => server.close() };
}

test('admin API rejects missing and wrong tokens', async () => {
  const t = await boot();
  assert.equal((await t.req('GET', '/api/admin/stats')).status, 401);
  assert.equal((await t.req('GET', '/api/admin/stats', undefined, { Authorization: 'Bearer nope' })).status, 401);
  assert.equal((await t.admin('GET', '/api/admin/stats')).status, 200);
  t.close();
});

test('admin can create a user, adjust the balance, and see it in lists and stats', async () => {
  const t = await boot();
  const made = await t.admin('POST', '/api/admin/users', { email: 'sam@example.com' });
  assert.equal(made.status, 201);
  const { userId, apiKey } = made.body;

  assert.equal((await t.admin('POST', `/api/admin/users/${userId}/adjust`, { amountUsd: 5, reason: '' })).status, 400); // reason required
  const credit = await t.admin('POST', `/api/admin/users/${userId}/adjust`, { amountUsd: 5, reason: 'welcome credit' });
  assert.equal(credit.body.balanceUsd, 5);
  assert.equal((await t.admin('POST', `/api/admin/users/${userId}/adjust`, { amountUsd: -50, reason: 'too much' })).status, 400); // never negative

  const solved = await t.req('POST', '/v1/solve', { type: 'ocr', queries: [B64] }, { Authorization: `Bearer ${apiKey}` });
  assert.equal(solved.status, 200);

  const users = await t.admin('GET', '/api/admin/users?q=sam');
  assert.equal(users.body.users.length, 1);
  assert.equal(users.body.users[0].balanceUsd, 4.999);

  const stats = await t.admin('GET', '/api/admin/stats');
  assert.equal(stats.body.solvesToday, 1);
  assert.equal(stats.body.revenueTodayUsd, 0.001);
  assert.deepEqual(stats.body.byTypeToday, { ocr: 1 });

  const tasks = await t.admin('GET', '/api/admin/tasks');
  assert.equal(tasks.body.tasks[0].user, 'sam@example.com');
  assert.equal(tasks.body.tasks[0].status, 'done');
  t.close();
});

test('suspending a user blocks their key immediately', async () => {
  const t = await boot();
  const { body } = await t.admin('POST', '/api/admin/users', { email: 'x@y.z' });
  const auth = { Authorization: `Bearer ${body.apiKey}` };
  assert.equal((await t.req('GET', '/v1/balance', undefined, auth)).status, 200);
  await t.admin('POST', `/api/admin/users/${body.userId}/status`, { status: 'suspended' });
  assert.equal((await t.req('GET', '/v1/balance', undefined, auth)).status, 401);
  await t.admin('POST', `/api/admin/users/${body.userId}/status`, { status: 'active' });
  assert.equal((await t.req('GET', '/v1/balance', undefined, auth)).status, 200);
  t.close();
});

test('pricing: update in USD per 1K and the next solve uses it', async () => {
  const t = await boot();
  const { body } = await t.admin('POST', '/api/admin/users', {});
  await t.store.post({ userId: body.userId, type: 'topup', amountMicros: usdToMicros(1), refId: 's' });
  const put = await t.admin('PUT', '/api/admin/pricing', { per1kUsd: { ocr: 2.5 } });
  assert.equal(put.body.per1kUsd.ocr, 2.5);
  assert.equal((await t.store.getSettings()).per1kUsd.ocr, 2.5);
  const solved = await t.req('POST', '/v1/solve', { type: 'ocr', queries: [B64] }, { Authorization: `Bearer ${body.apiKey}` });
  assert.equal(solved.body.chargedUsd, 0.0025);
  assert.equal((await t.admin('PUT', '/api/admin/pricing', { per1kUsd: { nonsense: 1 } })).status, 400);
  assert.equal((await t.admin('PUT', '/api/admin/pricing', { per1kUsd: { ocr: -1 } })).status, 400);
  t.close();
});

test('admin settings persist solve prices and top-up limits', async () => {
  const t = await boot();
  const saved = await t.admin('PUT', '/api/admin/settings', {
    per1kUsd: { ocr: 3 },
    minTopupUsd: 8,
    maxTopupUsd: 80,
  });
  assert.equal(saved.status, 200);
  assert.equal(saved.body.per1kUsd.ocr, 3);
  assert.equal(saved.body.minTopupUsd, 8);
  assert.equal((await t.admin('GET', '/api/admin/settings')).body.maxTopupUsd, 80);
  assert.equal((await t.store.getSettings()).minTopupUsd, 8);
  assert.equal((await t.admin('PUT', '/api/admin/settings', { minTopupUsd: 90, maxTopupUsd: 80 })).status, 400);
  t.close();
});

test('upstream status shows the CaptchaSonic balance', async () => {
  const t = await boot();
  const r = await t.admin('GET', '/api/admin/upstream');
  assert.equal(r.body.ok, true);
  assert.equal(r.body.balanceUsd, 42.5);
  t.close();
});

test('telegram bot acts for a user by id; wrong secret is rejected', async () => {
  const t = await boot();
  const bot = { 'X-Bot-Secret': BOT, 'X-Telegram-Id': '123456' };
  const b = await t.req('GET', '/v1/balance', undefined, bot);
  assert.equal(b.status, 200);
  assert.equal(b.body.balanceUsd, 0);
  assert.equal((await t.req('GET', '/v1/balance', undefined, { ...bot, 'X-Bot-Secret': 'wrong' })).status, 401);
  assert.equal((await t.req('GET', '/v1/balance', undefined, { 'X-Bot-Secret': BOT, 'X-Telegram-Id': 'abc' })).status, 400);
  // same Telegram id is the same account
  await t.store.post({ userId: (await t.store.ensureTelegramUser('123456')).id, type: 'topup', amountMicros: usdToMicros(2), refId: 'x' });
  assert.equal((await t.req('GET', '/v1/balance', undefined, bot)).body.balanceUsd, 2);
  t.close();
});

test('key rotation: new key works, old key is dead', async () => {
  const t = await boot();
  const { body } = await t.admin('POST', '/api/admin/users', {});
  const old = { Authorization: `Bearer ${body.apiKey}` };
  const rot = await t.req('POST', '/v1/keys/rotate', {}, old);
  assert.equal(rot.status, 200);
  assert.equal((await t.req('GET', '/v1/balance', undefined, old)).status, 401);
  assert.equal((await t.req('GET', '/v1/balance', undefined, { Authorization: `Bearer ${rot.body.apiKey}` })).status, 200);
  t.close();
});
