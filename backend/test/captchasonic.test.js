import test from 'node:test';
import assert from 'node:assert/strict';
import { CaptchaSonic, CaptchaSonicError } from '../src/captchasonic.js';
import { fakeUpstream } from './helpers.js';

const make = (handlers, opts = {}) => {
  const f = fakeUpstream(handlers);
  const client = new CaptchaSonic({ apiKey: 'sonic_test', fetchImpl: f.fetchImpl, sleep: async () => {}, ...opts });
  return { client, calls: f.calls };
};

test('token task: creates, polls through idle/processing, returns the solution', async () => {
  let polls = 0;
  const { client, calls } = make({
    '/createTask': () => ({ json: { errorId: 0, status: 'idle', taskId: 'T1' } }),
    '/getTaskResult': () => {
      polls += 1;
      if (polls === 1) return { json: { errorId: 0, status: 'processing', taskId: 'T1' } };
      return { json: { errorId: 0, status: 'completed', taskId: 'T1', solution: { token: 'tok', userAgent: 'UA' } } };
    },
  });
  const out = await client.solve({ type: 'AntiTurnstileTaskProxyLess', websiteURL: 'https://x', websiteKey: 'k' });
  assert.deepEqual(out.solution, { token: 'tok', userAgent: 'UA' });
  assert.equal(polls, 2);
  assert.equal(calls[0].body.apiKey, 'sonic_test'); // key goes in the body as "apiKey"
  assert.equal(calls[1].body.taskId, 'T1');
});

test('image task: answers come back directly with no polling', async () => {
  const { client, calls } = make({
    '/createTask': () => ({ json: { code: 200, msg: '', answers: [0, 3, 7] } }),
  });
  const out = await client.solve({ type: 'ReCaptchaV2Image', question: 'q', queries: ['x'] });
  assert.deepEqual(out.answers, [0, 3, 7]);
  assert.equal(calls.length, 1);
});

test('upstream error codes become named, classified errors', async () => {
  const { client } = make({ '/createTask': () => ({ json: { code: 3, msg: 'zero' } }) });
  await assert.rejects(client.solve({ type: 'OcrImage', queries: ['x'] }), (e) => {
    assert.ok(e instanceof CaptchaSonicError);
    assert.equal(e.errorName, 'ZERO_BALANCE');
    assert.equal(e.accountProblem, true);
    assert.equal(e.retryable, false);
    return true;
  });
  const slot = make({ '/createTask': () => ({ json: { code: 2 } }) });
  await assert.rejects(slot.client.solve({}), (e) => e.retryable === true && e.errorName === 'NO_SLOT_AVAILABLE');
});

test('failed token task surfaces errorDescription', async () => {
  const { client } = make({
    '/createTask': () => ({ json: { errorId: 0, status: 'idle', taskId: 'T' } }),
    '/getTaskResult': () => ({ json: { errorId: 0, status: 'failed', errorDescription: 'could not solve' } }),
  });
  await assert.rejects(client.solve({}), /could not solve/);
});

test('polling gives up after the task timeout', async () => {
  const { client } = make(
    {
      '/createTask': () => ({ json: { errorId: 0, status: 'idle', taskId: 'T' } }),
      '/getTaskResult': () => ({ json: { errorId: 0, status: 'processing' } }),
    },
    { taskTimeoutMs: -1 },
  );
  await assert.rejects(client.solve({}), (e) => e.timeout === true);
});

test('balance reads GET /balance with the key in the query', async () => {
  const { client, calls } = make({ '/balance': () => ({ json: { status: 'ok', balance: 99.99 } }) });
  const b = await client.getBalance();
  assert.equal(b.balance, 99.99);
  assert.equal(calls[0].path, '/balance');
});
