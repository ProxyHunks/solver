// Firebase ID tokens are preferred for website requests; API keys remain supported for integrations.
// Stored API keys are wrapped because browser storage can be blocked.
import { auth } from './firebase.js';

const KEY = 'solvr_api_key';

export function getKey() {
  try { return sessionStorage.getItem(KEY) || localStorage.getItem(KEY) || ''; } catch { return ''; }
}
export function saveKey(key, remember) {
  try {
    sessionStorage.setItem(KEY, key);
    if (remember) localStorage.setItem(KEY, key); else localStorage.removeItem(KEY);
  } catch { /* storage blocked: the key stays in memory for this page only */ }
}
export function clearKey() {
  try { sessionStorage.removeItem(KEY); localStorage.removeItem(KEY); } catch { /* ignore */ }
}
export function remembered() {
  try { return Boolean(localStorage.getItem(KEY)); } catch { return false; }
}

export class ApiError extends Error {
  constructor(status, code, message) { super(message); this.status = status; this.code = code; }
}

export async function api(method, path, body, keyOverride) {
  const key = keyOverride !== undefined
    ? keyOverride
    : auth.currentUser
      ? await auth.currentUser.getIdToken()
      : getKey();
  const res = await fetch(path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(key ? { Authorization: `Bearer ${key}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  let data = null;
  try { data = await res.json(); } catch { /* empty body */ }
  if (!res.ok) throw new ApiError(res.status, data?.error?.code, data?.error?.message || `Request failed (${res.status})`);
  return data;
}

export const usd = (n, d = 2) => (n == null ? '–' : `$${Number(n).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d })}`);
export const when = (ms) => (ms ? new Date(ms).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : '–');
export const TYPE_LABELS = {
  turnstile: 'Cloudflare Turnstile',
  recaptcha_v2_image: 'reCAPTCHA v2 image grid',
  hcaptcha_grid: 'hCaptcha image grid',
  hcaptcha_click: 'hCaptcha click',
  hcaptcha_drag: 'hCaptcha drag',
  aws_waf: 'AWS WAF image',
  ocr: 'Text / OCR',
  geetest_slide: 'GeeTest slide',
  geetest_image: 'GeeTest image',
  geetest_token: 'GeeTest token',
  mtcaptcha_token: 'MTCaptcha token',
  mtcaptcha_ocr: 'MTCaptcha text',
  prosopo: 'Prosopo',
  captchafox_slide: 'CaptchaFox slide',
  tiktok: 'TikTok',
};
