// Slide puzzles (GeeTest and others), driven by the rules in rules.js.
(() => {
  const S = window.__solvr;
  if (!S || !window.__SOLVR_SLIDE_RULES) return;
  let running = false;

  const ruleFor = () => window.__SOLVR_SLIDE_RULES.find((r) =>
    (!r.hosts || r.hosts.some((h) => location.hostname === h || location.hostname.endsWith(`.${h}`))) && document.querySelector(r.bg) && S.visible(document.querySelector(r.bg)));

  async function scan(force) {
    if (running || !(await S.allowed('slide', force))) return 0;
    const rule = ruleFor();
    if (!rule) {
      // GeeTest shows a button first. Open it when allowed.
      for (const r of window.__SOLVR_SLIDE_RULES) {
        const o = r.open && document.querySelector(r.open);
        if (o && S.visible(o) && !o.dataset.solvrOpened) { o.dataset.solvrOpened = '1'; S.click(o); return 1; }
      }
      return 0;
    }
    const bg = document.querySelector(rule.bg), piece = document.querySelector(rule.piece), handle = document.querySelector(rule.handle);
    if (!piece || !handle) return 0;
    running = true;
    try {
      await S.sleep(600); // let the images finish drawing
      const queries = [await S.elementImage(bg)], examples = [await S.elementImage(piece)];
      const res = await S.send({ type: 'solve', kind: rule.kind, force, payload: { queries, examples, websiteURL: location.href } });
      if (res.error || res.skipped) return 1;
      const raw = res.answers?.slide ?? res.answers; // [x, y] of the gap in the picture's own pixels
      const x = Array.isArray(raw) ? raw[0] : null;
      if (typeof x !== 'number') return 1;
      const natural = res.size?.[0] || bg.naturalWidth || bg.width || bg.getBoundingClientRect().width;
      const scale = bg.getBoundingClientRect().width / natural;
      const startLeft = piece.getBoundingClientRect().left - bg.getBoundingClientRect().left;
      await S.drag(handle, Math.max(0, x * scale - startLeft));
    } catch { /* leave the puzzle for the person */ } finally { running = false; }
    return 1;
  }
  S.watch(() => scan(false), 900);
  S.onForce(() => scan(true));
})();
