// Shared helpers for every content script. Loaded first. Never sees the API key:
// all network calls go through the background worker.
(() => {
  if (window.__solvr) return;

  const TYPES = ['turnstile', 'recaptcha', 'hcaptcha', 'ocr', 'slide'];
  const DEFAULT_MODES = { turnstile: 'auto', recaptcha: 'auto', hcaptcha: 'auto', ocr: 'auto', slide: 'auto' };

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  function send(msg) {
    return new Promise((resolve) => {
      try {
        chrome.runtime.sendMessage(msg, (res) => {
          void chrome.runtime.lastError;
          resolve(res || { error: 'No response from the extension' });
        });
      } catch { resolve({ error: 'Extension was reloaded. Refresh the page.' }); }
    });
  }

  async function settings() {
    const s = await chrome.storage.local.get(['enabled', 'modes', 'blacklist']);
    return { enabled: s.enabled !== false, modes: { ...DEFAULT_MODES, ...(s.modes || {}) }, blacklist: s.blacklist || [] };
  }

  function blocked(list, host) {
    return list.some((h) => host === h || host.endsWith(`.${h}`));
  }

  // true when this captcha type may run now. `force` is the popup's "Solve this page" button.
  async function allowed(type, force = false) {
    const s = await settings();
    const host = location.hostname;
    if (blocked(s.blacklist, host) && !force) return false;
    if (force) return s.modes[type] !== 'off';
    return s.enabled && s.modes[type] === 'auto';
  }

  const visible = (el) => {
    if (!el) return false;
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    return r.width > 2 && r.height > 2 && cs.visibility !== 'hidden' && cs.display !== 'none';
  };

  const fire = (el, type, init = {}) => {
    const Ctor = type.startsWith('pointer') ? PointerEvent : MouseEvent;
    el.dispatchEvent(new Ctor(type, { bubbles: true, cancelable: true, composed: true, view: window, button: 0, ...init }));
  };

  function click(el) {
    const r = el.getBoundingClientRect();
    const init = { clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 };
    for (const t of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']) fire(el, t, init);
  }

  // Drag `el` to the right by dx pixels with an eased path.
  async function drag(el, dx) {
    const r = el.getBoundingClientRect();
    const x0 = r.left + r.width / 2, y0 = r.top + r.height / 2;
    fire(el, 'pointerdown', { clientX: x0, clientY: y0 });
    fire(el, 'mousedown', { clientX: x0, clientY: y0 });
    const steps = 24;
    for (let i = 1; i <= steps; i++) {
      const p = i / steps, e = 1 - (1 - p) ** 3;
      const init = { clientX: x0 + dx * e, clientY: y0 + Math.sin(p * Math.PI) * 2 };
      fire(document, 'pointermove', init);
      fire(document, 'mousemove', init);
      await sleep(14 + Math.random() * 10);
    }
    const end = { clientX: x0 + dx, clientY: y0 };
    fire(document, 'pointerup', end);
    fire(document, 'mouseup', end);
  }

  const toDataUrl = async (url) => {
    if (url.startsWith('data:')) return url;
    const r = await send({ type: 'fetch-image', url });
    if (r.error) throw new Error(r.error);
    return r.dataUrl;
  };
  const stripPrefix = (dataUrl) => dataUrl.replace(/^data:[^,]*,/, '');

  const loadImage = (src) => new Promise((res, rej) => {
    const i = new Image();
    i.onload = () => res(i);
    i.onerror = () => rej(new Error('Image failed to load'));
    i.src = src;
  });

  // Cuts one image into rows x cols tiles. Returns base64 PNGs (no prefix).
  async function cropGrid(src, rows, cols) {
    const img = await loadImage(await toDataUrl(src));
    const w = Math.floor(img.naturalWidth / cols), h = Math.floor(img.naturalHeight / rows);
    const out = [];
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const cv = document.createElement('canvas');
      cv.width = w; cv.height = h;
      cv.getContext('2d').drawImage(img, c * w, r * h, w, h, 0, 0, w, h);
      out.push(stripPrefix(cv.toDataURL('image/png')));
    }
    return out;
  }

  // Base64 of an <img>, <canvas> or element with a CSS background-image.
  async function elementImage(el) {
    if (el.tagName === 'CANVAS') return stripPrefix(el.toDataURL('image/png'));
    let src = el.tagName === 'IMG' ? (el.currentSrc || el.src) : '';
    if (!src) {
      const m = /url\(["']?(.*?)["']?\)/.exec(getComputedStyle(el).backgroundImage || '');
      src = m ? m[1] : '';
    }
    if (!src) throw new Error('No image found');
    return stripPrefix(await toDataUrl(src));
  }

  // Runs `fn` now and whenever the page changes (debounced).
  function watch(fn, delay = 700) {
    let t = null;
    const go = () => { clearTimeout(t); t = setTimeout(fn, delay); };
    new MutationObserver(go).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['src', 'style', 'class'] });
    go();
  }

  // Popup's "Solve this page" button reaches every frame through this.
  const forceHandlers = [];
  chrome.runtime.onMessage.addListener((msg, _s, sendResponse) => {
    if (msg?.type !== 'scan') return false;
    Promise.all(forceHandlers.map((h) => h())).then((r) => sendResponse({ found: r.reduce((a, b) => a + (b || 0), 0) }));
    return true;
  });

  window.__solvr = { TYPES, sleep, send, settings, allowed, visible, click, drag, toDataUrl, stripPrefix, cropGrid, elementImage, watch, onForce: (h) => forceHandlers.push(h) };
})();
