import test from 'node:test';
import assert from 'node:assert/strict';
import { makeApi, BackendError } from '../src/api.js';

const fakeFetch = (respond) => {
  const calls = [];
  const impl = async (url, init) => {
    calls.push({ url, init, body: init.body ? JSON.parse(init.body) : null });
    const out = respond(url, init);
    return { ok: out.status < 400, status: out.status, json: async () => out.json };
  };
  return { impl, calls };
};

test('sends the bot secret and the telegram id on every call', async () => {
  const f = fakeFetch(() => ({ status: 200, json: { balanceUsd: 1.5 } }));
  const api = makeApi({ baseUrl: 'http://x/', botSecret: 'sek', fetchImpl: f.impl });
  const b = await api.balance(777);
  assert.equal(b.balanceUsd, 1.5);
  assert.equal(f.calls[0].url, 'http://x/v1/balance');
  assert.equal(f.calls[0].init.headers['X-Bot-Secret'], 'sek');
  assert.equal(f.calls[0].init.headers['X-Telegram-Id'], '777');
});

test('ocr solve posts the image as a one-item queries array', async () => {
  const f = fakeFetch(() => ({ status: 200, json: { answers: ['AB12'] } }));
  const api = makeApi({ baseUrl: 'http://x', botSecret: 's', fetchImpl: f.impl });
  await api.solveOcr(1, 'BASE64DATA');
  assert.deepEqual(f.calls[0].body, { type: 'ocr', queries: ['BASE64DATA'] });
});

test('backend errors keep their code and message for the user', async () => {
  const f = fakeFetch(() => ({ status: 402, json: { error: { code: 'insufficient_balance', message: 'Balance too low.' } } }));
  const api = makeApi({ baseUrl: 'http://x', botSecret: 's', fetchImpl: f.impl });
  await assert.rejects(api.solveOcr(1, 'x'), (e) => e instanceof BackendError && e.code === 'insufficient_balance' && e.message === 'Balance too low.');
});
