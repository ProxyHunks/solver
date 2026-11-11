// Service worker. The only place that talks to the Solvr backend, so the API key never
// reaches a web page or a content script.
const DEFAULTS = { apiBase: '', apiKey: '', enabled: true, modes: {}, blacklist: [] };
const TYPE_OF_KIND = {
  turnstile: 'turnstile', recaptcha_v2_image: 'recaptcha', hcaptcha_grid: 'hcaptcha',
  ocr: 'ocr', geetest_slide: 'slide', captchafox_slide: 'slide',
};

async function getSettings() {
  return { ...DEFAULTS, ...(await chrome.storage.local.get(Object.keys(DEFAULTS))) };
}

function validBase(url) {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' || u.hostname === 'localhost' || u.hostname === '127.0.0.1';
  } catch { return false; }
}

async function backend(method, path, body) {
  const s = await getSettings();
  if (!s.apiKey || !s.apiBase) throw new Error('Open the Solvr popup and enter your API URL and key.');
  if (!validBase(s.apiBase)) throw new Error('The API URL must start with https://');
  const res = await fetch(`${s.apiBase.replace(/\/$/, '')}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${s.apiKey}` },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  let data = null;
  try { data = await res.json(); } catch { /* no body */ }
  if (!res.ok) throw new Error(data?.error?.message || `Request failed (${res.status})`);
  return data;
}

// Safety valve: a page stuck in a loop must not drain a balance.
const recent = new Map(); // tabId -> timestamps
function overLimit(tabId, max = 24, windowMs = 60_000) {
  const now = Date.now();
  const list = (recent.get(tabId) || []).filter((t) => now - t < windowMs);
  if (list.length >= max) { recent.set(tabId, list); return true; }
  list.push(now);
  recent.set(tabId, list);
  return false;
}

// Runs in the page itself (MAIN world) so it can call the site's own Turnstile callback.
function applyTurnstileToken(token, siteKey) {
  const fields = new Set();
  document.querySelectorAll('input[name="cf-turnstile-response"], input[name$="_response"][id^="cf-chl-widget"]').forEach((el) => fields.add(el));
  const widgets = [...document.querySelectorAll('.cf-turnstile')].filter((w) => !siteKey || w.getAttribute('data-sitekey') === siteKey || !w.getAttribute('data-sitekey'));
  for (const w of widgets) {
    let input = w.querySelector('input[name="cf-turnstile-response"]');
    if (!input) {
      input = document.createElement('input');
      input.type = 'hidden';
      input.name = 'cf-turnstile-response';
      w.appendChild(input);
    }
    fields.add(input);
  }
  fields.forEach((el) => {
    el.value = token;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  });
  let called = false;
  for (const w of widgets) {
    const name = w.getAttribute('data-callback');
    const fn = name && name.split('.').reduce((o, k) => (o ? o[k] : undefined), window);
    if (typeof fn === 'function') { fn(token); called = true; }
  }
  return { fields: fields.size, called };
}

// Generic solve used by every module. The worker re-checks the settings so a content script
// cannot bypass the on/off switches or the blacklist.
async function solve(msg, sender) {
  const s = await getSettings();
  const type = TYPE_OF_KIND[msg.kind];
  if (!type) throw new Error('Unsupported captcha type');
  const mode = { turnstile: 'auto', recaptcha: 'auto', hcaptcha: 'auto', ocr: 'auto', slide: 'auto', ...s.modes }[type];
  const host = sender.tab?.url ? new URL(sender.tab.url).hostname : '';
  const listed = s.blacklist.some((h) => host === h || host.endsWith(`.${h}`));
  if (mode === 'off') return { skipped: true };
  if (!msg.force && (!s.enabled || mode !== 'auto' || listed)) return { skipped: true };
  if (!sender.tab?.id) throw new Error('No tab');
  if (overLimit(sender.tab.id)) throw new Error('Too many solves in a minute on this tab. Paused to protect your balance.');
  const payload = { ...msg.payload, type: msg.kind };
  if (!payload.websiteURL && ['turnstile', 'geetest_slide', 'captchafox_slide'].includes(msg.kind)) payload.websiteURL = sender.tab.url;
  const out = await backend('POST', '/v1/solve', payload);
  return { ...out };
}

async function solveTurnstile(msg, sender) {
  const out = await solve({ kind: 'turnstile', force: msg.force, payload: {
    websiteKey: msg.siteKey,
    ...(msg.action || msg.cdata ? { metadata: { action: msg.action || undefined, cdata: msg.cdata || undefined } } : {}),
  } }, sender);
  if (out.skipped) return out;
  const token = out.solution?.token;
  if (!token) throw new Error('No token returned');
  const [{ result }] = await chrome.scripting.executeScript({
    target: { tabId: sender.tab.id, frameIds: [sender.frameId ?? 0] },
    world: 'MAIN', func: applyTurnstileToken, args: [token, msg.siteKey],
  });
  return { solved: true, balanceUsd: out.balanceUsd, ...result };
}

async function fetchImage(msg) {
  const u = new URL(msg.url);
  if (!['https:', 'http:'].includes(u.protocol)) throw new Error('Bad image URL');
  const res = await fetch(msg.url, { credentials: 'omit' });
  if (!res.ok) throw new Error(`Image fetch failed (${res.status})`);
  const buf = new Uint8Array(await res.arrayBuffer());
  let bin = '';
  for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return { dataUrl: `data:${res.headers.get('content-type') || 'image/png'};base64,${btoa(bin)}` };
}

const handlers = {
  'solve-turnstile': solveTurnstile,
  solve,
  'fetch-image': fetchImage,
  balance: async () => backend('GET', '/v1/balance'),
};

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  const handler = handlers[msg?.type];
  if (!handler) return false;
  handler(msg, sender).then(sendResponse, (e) => sendResponse({ error: e.message }));
  return true;
});
