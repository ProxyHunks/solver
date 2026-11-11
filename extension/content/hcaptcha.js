// hCaptcha image-grid challenges. Runs inside hCaptcha's own frames.
// Selectors are from memory of the public widget and are unverified against the live site.
(() => {
  const S = window.__solvr;
  if (!S || !/(^|\.)hcaptcha\.com$/.test(location.hostname)) return;
  let clickedBox = false, running = false;

  async function scan(force) {
    if (!(await S.allowed('hcaptcha', force))) return 0;
    const box = document.querySelector('#checkbox');
    if (box && S.visible(box) && box.getAttribute('aria-checked') !== 'true') {
      if (!clickedBox || force) { clickedBox = true; S.click(box); }
      return 1;
    }
    const grid = document.querySelector('.task-grid');
    if (!grid || !S.visible(grid) || running) return 0;
    running = true;
    try {
      for (let round = 0; round < 6; round++) {
        const question = document.querySelector('.prompt-text')?.innerText.replace(/\s+/g, ' ').trim();
        const cells = [...document.querySelectorAll('.task-grid .task-image')];
        if (!question || !cells.length) break;
        let queries;
        try {
          queries = await Promise.all(cells.map((c) => S.elementImage(c.querySelector('.image') || c)));
        } catch { break; }
        const res = await S.send({ type: 'solve', kind: 'hcaptcha_grid', force, payload: { question, queries } });
        if (res.error || res.skipped || !Array.isArray(res.answers)) break;
        for (const idx of res.answers) {
          if (cells[idx]) { S.click(cells[idx]); await S.sleep(180 + Math.random() * 200); }
        }
        S.click(document.querySelector('.button-submit'));
        await S.sleep(3000);
        if (!S.visible(document.querySelector('.task-grid'))) break;
      }
    } finally { running = false; }
    return 1;
  }
  S.watch(() => scan(false), 900);
  S.onForce(() => scan(true));
})();
