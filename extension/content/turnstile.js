// Cloudflare Turnstile. Top frame only; widgets sit in the page itself.
(() => {
  const S = window.__solvr;
  if (!S || window.top !== window) return;
  const attempted = new Set();

  function siteKeys() {
    const found = new Map();
    document.querySelectorAll('.cf-turnstile[data-sitekey]').forEach((el) => {
      found.set(el.getAttribute('data-sitekey'), { action: el.getAttribute('data-action') || undefined, cdata: el.getAttribute('data-cdata') || undefined });
    });
    document.querySelectorAll('iframe[src*="challenges.cloudflare.com"]').forEach((f) => {
      const m = /\/(0x4[A-Za-z0-9_-]{10,})\//.exec(f.src);
      if (m && !found.has(m[1])) found.set(m[1], {});
    });
    return found;
  }

  async function scan(force) {
    if (!(await S.allowed('turnstile', force))) return 0;
    const keys = siteKeys();
    for (const [siteKey, meta] of keys) {
      if (attempted.has(siteKey) && !force) continue;
      attempted.add(siteKey);
      S.send({ type: 'solve-turnstile', siteKey, force, ...meta }).then((res) => { if (res?.error) attempted.delete(siteKey); });
    }
    return keys.size;
  }
  S.watch(() => scan(false), 800);
  S.onForce(() => scan(true));
})();
