// reCAPTCHA v2 image challenges. Runs inside Google's own frames (anchor = checkbox, bframe = challenge).
(() => {
  const S = window.__solvr;
  if (!S) return;
  const path = location.pathname;
  const isAnchor = /\/recaptcha\/(api2|enterprise)\/anchor/.test(path);
  const isChallenge = /\/recaptcha\/(api2|enterprise)\/bframe/.test(path);
  if (!isAnchor && !isChallenge) return;

  let clickedBox = false;
  async function anchor(force) {
    if (!(await S.allowed('recaptcha', force))) return 0;
    const box = document.querySelector('#recaptcha-anchor');
    if (!box || box.getAttribute('aria-checked') === 'true') return 0;
    if (clickedBox && !force) return 1;
    clickedBox = true;
    S.click(box);
    return 1;
  }

  let running = false;
  async function challenge(force) {
    if (running || !(await S.allowed('recaptcha', force))) return 0;
    if (!S.visible(document.querySelector('.rc-imageselect-challenge'))) return 0;
    running = true;
    try {
      for (let round = 0; round < 8; round++) {
        const table = document.querySelector('table.rc-imageselect-table-33, table.rc-imageselect-table-44, table.rc-imageselect-table-42');
        const desc = document.querySelector('.rc-imageselect-desc-no-canonical, .rc-imageselect-desc');
        if (!table || !desc) break;
        const question = desc.innerText.replace(/\s+/g, ' ').trim();
        const tiles = [...table.querySelectorAll('td.rc-imageselect-tile, .rc-imageselect-tile')];
        const rows = table.rows.length, cols = Math.round(tiles.length / rows);
        const imgs = tiles.map((t) => t.querySelector('img'));
        if (imgs.some((i) => !i || !i.src)) break;
        const srcs = [...new Set(imgs.map((i) => i.src))];
        let queries;
        try {
          queries = srcs.length === 1
            ? await S.cropGrid(srcs[0], rows, cols)
            : await Promise.all(imgs.map(async (i) => S.stripPrefix(await S.toDataUrl(i.src))));
        } catch { break; }
        const res = await S.send({ type: 'solve', kind: 'recaptcha_v2_image', force, payload: { question, queries } });
        if (res.error || res.skipped || !Array.isArray(res.answers)) break;
        // answers are tile indexes counted from 0, left to right then top to bottom
        for (const idx of res.answers) {
          if (tiles[idx]) { S.click(tiles[idx]); await S.sleep(200 + Math.random() * 200); }
        }
        const dynamic = /once there are none left|until there are none/i.test(question);
        if (dynamic && res.answers.length) { await S.sleep(2200); continue; } // new tiles fade in
        S.click(document.querySelector('#recaptcha-verify-button'));
        await S.sleep(2500);
        if (!S.visible(document.querySelector('.rc-imageselect-challenge'))) break; // done
        if (document.querySelector('.rc-imageselect-error-select-more, .rc-imageselect-incorrect-response')?.offsetParent === null) break;
      }
    } finally { running = false; }
    return 1;
  }

  const scan = (force) => (isAnchor ? anchor(force) : challenge(force));
  S.watch(() => scan(false), 900);
  S.onForce(() => scan(true));
})();
