import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTask, SOLVE_KINDS } from '../src/tasks.js';

const IMG = 'A'.repeat(40);

test('new kinds build the upstream task shapes', () => {
  assert.deepEqual(buildTask({ type: 'prosopo', websiteURL: 'https://x.io', queries: [IMG, IMG] }).task,
    { type: 'prosopoClassification', websiteURL: 'https://x.io', queries: [IMG, IMG] });
  assert.equal(buildTask({ type: 'geetest_slide', queries: [IMG], examples: [IMG], websiteKey: 'k' }).task.websiteKEY, 'k');
  assert.equal(buildTask({ type: 'mtcaptcha_token', websiteURL: 'https://x.io', websiteKey: 'MTPublic-x' }).task.type, 'MtCaptchaTaskProxyless');
  assert.equal(buildTask({ type: 'mtcaptcha_ocr', websiteURL: 'https://x.io', queries: [IMG] }).task.module, 'mtcaptcha');
  assert.equal(buildTask({ type: 'captchafox_slide', websiteURL: 'https://x.io', queries: [IMG] }).task.type, 'slideImage');
  assert.equal(buildTask({ type: 'tiktok', question: 'tiktok_click:Select 2', queries: [IMG] }).task.websiteURL, 'www.tiktok.com');
});

test('new kinds validate input', () => {
  assert.throws(() => buildTask({ type: 'prosopo', queries: [IMG] }), /websiteURL/);
  assert.throws(() => buildTask({ type: 'geetest_image', queries: [IMG] }), /captchaId/);
  assert.ok(SOLVE_KINDS.includes('tiktok'));
});
