// Text captchas on any site. You pick the image and the input box once; the pair is remembered per site.
(() => {
  const S = window.__solvr;
  if (!S || window.top !== window) return;
  const key = () => `ocr:${location.hostname}`;

  function selectorFor(el) {
    if (el.id && document.querySelectorAll(`#${CSS.escape(el.id)}`).length === 1) return `#${CSS.escape(el.id)}`;
    const parts = [];
    for (let n = el; n && n.nodeType === 1 && n !== document.documentElement; n = n.parentElement) {
      const sibs = [...n.parentElement.children].filter((c) => c.tagName === n.tagName);
      parts.unshift(`${n.tagName.toLowerCase()}${sibs.length > 1 ? `:nth-of-type(${sibs.indexOf(n) + 1})` : ''}`);
      if (n.id && document.querySelectorAll(`#${CSS.escape(n.id)}`).length === 1) { parts[0] = `#${CSS.escape(n.id)}`; break; }
    }
    return parts.join(' > ');
  }

  async function solveOnce(rule, force) {
    const img = document.querySelector(rule.img), input = document.querySelector(rule.input);
    if (!img || !input || !S.visible(img)) return 0;
    const sig = img.currentSrc || img.src || '';
    if (!force && img.dataset.solvrDone === sig) return 1;
    img.dataset.solvrDone = sig;
    let b64;
    try { b64 = await S.elementImage(img); } catch { return 0; }
    const res = await S.send({ type: 'solve', kind: 'ocr', force, payload: { queries: [b64] } });
    const text = Array.isArray(res.answers) ? res.answers[0] : null;
    if (typeof text === 'string' && text) {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      setter.call(input, text);
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
    } else if (res.error) delete img.dataset.solvrDone;
    return 1;
  }

  async function scan(force) {
    if (!(await S.allowed('ocr', force))) return 0;
    const { [key()]: rule } = await chrome.storage.local.get(key());
    return rule ? solveOnce(rule, force) : 0;
  }

  // Element picker: first click = captcha image, second click = the box to type into.
  function startPicker() {
    const banner = document.createElement('div');
    banner.textContent = 'Solvr: click the captcha image';
    banner.style.cssText = 'position:fixed;z-index:2147483647;top:12px;left:50%;transform:translateX(-50%);background:#0f7b5f;color:#fff;font:600 14px system-ui;padding:10px 16px;border-radius:8px;box-shadow:0 4px 16px #0005';
    document.documentElement.appendChild(banner);
    const picked = {};
    const onClick = async (e) => {
      e.preventDefault(); e.stopPropagation();
      const el = e.target;
      if (!picked.img) {
        picked.img = selectorFor(el);
        banner.textContent = 'Now click the box where the text goes';
      } else {
        picked.input = selectorFor(el);
        document.removeEventListener('click', onClick, true);
        banner.textContent = 'Saved. Solving…';
        await chrome.storage.local.set({ [key()]: picked });
        setTimeout(() => banner.remove(), 1500);
        scan(true);
      }
    };
    document.addEventListener('click', onClick, true);
    setTimeout(() => { document.removeEventListener('click', onClick, true); banner.remove(); }, 60_000);
  }

  chrome.runtime.onMessage.addListener((msg, _s, sendResponse) => {
    if (msg?.type === 'start-picker') { startPicker(); sendResponse({ ok: true }); }
    if (msg?.type === 'forget-ocr') { chrome.storage.local.remove(key()).then(() => sendResponse({ ok: true })); return true; }
    return false;
  });
  S.watch(() => scan(false), 900);
  S.onForce(() => scan(true));
})();
