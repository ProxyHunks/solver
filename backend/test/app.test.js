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

async function boot(handlers) {
  const f = fakeUpstream(handlers);
  const store = new MemoryStore();
  const upstream = new CaptchaSonic({ apiKey: 'sonic_test', fetchImpl: f.fetchImpl, sleep: async () => {} });
  const alerts = [];
  const solver = new SolveService({
    store, upstream, pricing: { ...DEFAULT_PRICING }, sleep: async () => {}, onAccountProblem: (e) => alerts.push(e.errorName),
  });
  const gateway = new MockGateway({ webhookSecret: 'whsec' });
  const app = createApp({
    store, solver, gateway, upstream,
    config: {
      adminToken: 'admin-token-for-tests-1234567', botSecret: 'bot-secret-for-tests', minTopupUsd: 5, maxTopupUsd: 1000,
      coins: [{ coin: 'USDT', network: 'TRC20' }],
    },
  });
  const server = app.listen(0);
  const base = `http://127.0.0.1:${server.address().port}`;
  const { user, apiKey } = await store.createUser({ email: 'a@b.c' });
  const call = async (method, path, body, headers = {}) => {
    const r = await fetch(base + path, {
      method,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}`, ...headers },
      body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
    });
    return { status: r.status, body: await r.json() };
  };
  return { f, store, user, apiKey, call, gateway, alerts, base, close: () => server.close() };
}

const IMG = { type: 'recaptcha_v2_image', question: 'Select all crosswalks', queries: [B64, B64] };

test('successful solve charges once and returns answers', async () => {
  const t = await boot({ '/createTask': () => ({ json: { code: 200, answers: [0, 3] } }) });
  await t.store.post({ userId: t.user.id, type: 'topup', amountMicros: usdToMicros(1), refId: 'seed' });
  const r = await t.call('POST', '/v1/solve', IMG);
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.answers, [0, 3]);
  assert.equal(r.body.chargedUsd, 0.001);
  assert.equal(r.body.balanceUsd, 0.999);
  t.close();
});

test('failed solve refunds the charge and hides upstream details', async () => {
  const t = await boot({ '/createTask': () => ({ json: { code: 12, msg: 'nope' } }) });
  await t.store.post({ userId: t.user.id, type: 'topup', amountMicros: usdToMicros(1), refId: 'seed' });
  const r = await t.call('POST', '/v1/solve', IMG);
  assert.equal(r.status, 422);
  assert.equal(r.body.error.code, 'captcha_unsolvable');
  assert.equal(await t.store.balance(t.user.id), usdToMicros(1)); // fully refunded
  t.close();
});

test('upstream out of credit: customer gets 503 and is refunded, you get an alert', async () => {
  const t = await boot({ '/createTask': () => ({ json: { code: 3, msg: 'zero balance' } }) });
  await t.store.post({ userId: t.user.id, type: 'topup', amountMicros: usdToMicros(1), refId: 'seed' });
  const r = await t.call('POST', '/v1/solve', IMG);
  assert.equal(r.status, 503);
  assert.ok(!JSON.stringify(r.body).includes('ZERO_BALANCE'));
  assert.deepEqual(t.alerts, ['ZERO_BALANCE']);
  assert.equal(await t.store.balance(t.user.id), usdToMicros(1));
  t.close();
});

test('retries a busy upstream, then succeeds', async () => {
  let n = 0;
  const t = await boot({
    '/createTask': () => (++n < 3 ? { json: { code: 2 } } : { json: { code: 200, answers: ['AB12'] } }),
  });
  await t.store.post({ userId: t.user.id, type: 'topup', amountMicros: usdToMicros(1), refId: 'seed' });
  const r = await t.call('POST', '/v1/solve', { type: 'ocr', queries: [B64] });
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.answers, ['AB12']);
  assert.equal(n, 3);
  t.close();
});

test('no balance: 402 and upstream is never called', async () => {
  const t = await boot({ '/createTask': () => ({ json: { code: 200, answers: [] } }) });
  const r = await t.call('POST', '/v1/solve', IMG);
  assert.equal(r.status, 402);
  assert.equal(t.f.calls.length, 0);
  t.close();
});

test('bad input and missing key are rejected before any charge', async () => {
  const t = await boot({});
  await t.store.post({ userId: t.user.id, type: 'topup', amountMicros: usdToMicros(1), refId: 'seed' });
  assert.equal((await t.call('POST', '/v1/solve', { type: 'nope' })).status, 400);
  assert.equal((await t.call('POST', '/v1/solve', { type: 'ocr', queries: [] })).status, 400);
  assert.equal((await t.call('POST', '/v1/solve', IMG, { Authorization: 'Bearer wrong' })).status, 401);
  assert.equal(await t.store.balance(t.user.id), usdToMicros(1));
  t.close();
});

test('turnstile token flow sends the documented task fields', async () => {
  const t = await boot({
    '/createTask': () => ({ json: { errorId: 0, status: 'idle', taskId: 'T9' } }),
    '/getTaskResult': () => ({ json: { errorId: 0, status: 'completed', solution: { token: 'abc', userAgent: 'UA' } } }),
  });
  await t.store.post({ userId: t.user.id, type: 'topup', amountMicros: usdToMicros(1), refId: 'seed' });
  const r = await t.call('POST', '/v1/solve', { type: 'turnstile', websiteURL: 'https://x.com', websiteKey: '0x4AAA', metadata: { action: 'login' } });
  assert.equal(r.status, 200);
  assert.equal(r.body.solution.token, 'abc');
  const sent = t.f.calls[0].body.task;
  assert.equal(sent.type, 'AntiTurnstileTaskProxyLess');
  assert.equal(sent.websiteKey, '0x4AAA');
  assert.equal(sent.metadata.action, 'login');
  t.close();
});

test('crypto top-up: invoice, signed webhook credits once, replays and bad signatures do nothing', async () => {
  const t = await boot({});
  const inv = await t.call('POST', '/v1/topups', { amountUsd: 10, coin: 'USDT', network: 'TRC20' });
  assert.equal(inv.status, 201);
  assert.ok(inv.body.address);

  const raw = JSON.stringify({ invoice_id: inv.body.invoiceId, status: 'confirmed', tx_hash: '0xabc', received_usd: 10 });
  const hook = (sig) => fetch(`${t.base}/webhooks/crypto`, { method: 'POST', body: raw, headers: { 'x-signature': sig } });

  assert.equal((await hook('deadbeef')).status, 401);
  assert.equal(await t.store.balance(t.user.id), 0);

  const good = t.gateway.sign(Buffer.from(raw));
  assert.equal((await hook(good)).status, 200);
  assert.equal((await hook(good)).status, 200); // gateway retries the same event
  assert.equal(await t.store.balance(t.user.id), usdToMicros(10)); // credited exactly once

  const status = await t.call('GET', `/v1/topups/${inv.body.invoiceId}`);
  assert.equal(status.body.status, 'paid');
  t.close();
});

test('top-up validation: unknown coin and out-of-range amounts', async () => {
  const t = await boot({});
  assert.equal((await t.call('POST', '/v1/topups', { amountUsd: 10, coin: 'DOGE', network: 'X' })).status, 400);
  assert.equal((await t.call('POST', '/v1/topups', { amountUsd: 1, coin: 'USDT', network: 'TRC20' })).status, 400);
  t.close();
});

test('concurrent solves never overspend the balance', async () => {
  const t = await boot({ '/createTask': () => ({ json: { code: 200, answers: [1] } }) });
  await t.store.post({ userId: t.user.id, type: 'topup', amountMicros: usdToMicros(0.003), refId: 'seed' }); // 3 solves' worth
  const results = await Promise.all(Array.from({ length: 10 }, () => t.call('POST', '/v1/solve', IMG)));
  assert.equal(results.filter((r) => r.status === 200).length, 3);
  assert.equal(results.filter((r) => r.status === 402).length, 7);
  assert.equal(await t.store.balance(t.user.id), 0);
  t.close();
});
