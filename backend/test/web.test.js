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

async function boot(configExtra = {}, firebaseAuth = null) {
  const f = fakeUpstream({ '/createTask': () => ({ json: { code: 200, answers: ['Z9'] } }) });
  const store = new MemoryStore();
  const upstream = new CaptchaSonic({ apiKey: 'sonic_test', fetchImpl: f.fetchImpl, sleep: async () => {} });
  const solver = new SolveService({ store, upstream, pricing: { ...DEFAULT_PRICING }, sleep: async () => {} });
  const app = createApp({
    store, solver, upstream, gateway: new MockGateway({ webhookSecret: 'w' }),
    firebaseAuth,
    config: { adminToken: 'x'.repeat(30), minTopupUsd: 5, maxTopupUsd: 1000, coins: [{ coin: 'USDT', network: 'TRC20' }], ...configExtra },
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
  return { store, req, close: () => server.close() };
}

test('signup returns a working key; email is optional and validated', async () => {
  const t = await boot();
  const a = await t.req('POST', '/v1/signup', {});
  assert.equal(a.status, 201);
  assert.match(a.body.apiKey, /^solvr_/);
  const auth = { Authorization: `Bearer ${a.body.apiKey}` };
  const me = await t.req('GET', '/v1/me', undefined, auth);
  assert.equal(me.body.balanceUsd, 0);
  assert.equal(me.body.email, null);

  const b = await t.req('POST', '/v1/signup', { email: 'Sam@Example.com' });
  const me2 = await t.req('GET', '/v1/me', undefined, { Authorization: `Bearer ${b.body.apiKey}` });
  assert.equal(me2.body.email, 'sam@example.com');

  assert.equal((await t.req('POST', '/v1/signup', { email: 'not-an-email' })).status, 400);
  t.close();
});

test('signup is rate limited per IP', async () => {
  const t = await boot({ signupPerHour: 2 });
  assert.equal((await t.req('POST', '/v1/signup', {})).status, 201);
  assert.equal((await t.req('POST', '/v1/signup', {})).status, 201);
  const third = await t.req('POST', '/v1/signup', {});
  assert.equal(third.status, 429);
  assert.equal(third.body.error.code, 'rate_limited');
  t.close();
});

test('Firebase ID tokens create and authenticate a Firestore-shaped user profile', async () => {
  const firebaseAuth = {
    verifyIdToken: async (token) => {
      if (token !== 'valid-id-token') throw new Error('invalid');
      return { uid: 'firebase-user-1', email: 'firebase@example.com' };
    },
  };
  const t = await boot({}, firebaseAuth);
  const auth = { Authorization: 'Bearer valid-id-token' };
  const created = await t.req('POST', '/v1/auth/profile', {}, auth);
  assert.equal(created.status, 201);
  assert.match(created.body.apiKey, /^solvr_/);
  assert.equal((await t.req('GET', '/v1/me', undefined, auth)).body.email, 'firebase@example.com');
  const duplicate = await t.req('POST', '/v1/auth/profile', {}, auth);
  assert.equal(duplicate.body.apiKey, null);
  assert.equal((await t.req('GET', '/v1/me', undefined, { Authorization: 'Bearer invalid' })).status, 401);
  t.close();
});

test('public pricing needs no key and reports USD per 1K', async () => {
  const t = await boot();
  const r = await t.req('GET', '/v1/pricing');
  assert.equal(r.status, 200);
  assert.equal(r.body.per1kUsd.turnstile, 1);
  t.close();
});

test('usage and top-up history only show the caller\'s own records', async () => {
  const t = await boot();
  const a = await t.req('POST', '/v1/signup', {});
  const b = await t.req('POST', '/v1/signup', {});
  const ha = { Authorization: `Bearer ${a.body.apiKey}` };
  const hb = { Authorization: `Bearer ${b.body.apiKey}` };
  const userA = (await t.store.userByApiKey(a.body.apiKey)).id;
  await t.store.post({ userId: userA, type: 'topup', amountMicros: usdToMicros(1), refId: 's' });

  assert.equal((await t.req('POST', '/v1/solve', { type: 'ocr', queries: [B64] }, ha)).status, 200);
  await t.req('POST', '/v1/topups', { amountUsd: 10, coin: 'USDT', network: 'TRC20' }, ha);

  const ua = await t.req('GET', '/v1/usage', undefined, ha);
  assert.equal(ua.body.tasks.length, 1);
  assert.equal(ua.body.tasks[0].chargedUsd, 0.001);
  assert.equal((await t.req('GET', '/v1/usage', undefined, hb)).body.tasks.length, 0);

  assert.equal((await t.req('GET', '/v1/topups', undefined, ha)).body.topups.length, 1);
  assert.equal((await t.req('GET', '/v1/topups', undefined, hb)).body.topups.length, 0);
  t.close();
});
