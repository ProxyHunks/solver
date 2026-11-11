const $ = (id) => document.getElementById(id);
const status = (text, kind = '') => { $('status').textContent = text; $('status').className = kind; };
const usd = (n) => `$${Number(n).toFixed(3)}`;
const TYPES = [['turnstile', 'Cloudflare Turnstile'], ['recaptcha', 'reCAPTCHA v2 images'], ['hcaptcha', 'hCaptcha images'], ['ocr', 'Text / OCR'], ['slide', 'Slide puzzles']];

function send(msg) {
  return new Promise((resolve) => chrome.runtime.sendMessage(msg, (res) => {
    void chrome.runtime.lastError;
    resolve(res || { error: 'No response from the extension' });
  }));
}

async function showBalance() {
  const r = await send({ type: 'balance' });
  $('balance').textContent = r.error ? '' : usd(r.balanceUsd);
  return r;
}

const activeTab = async () => (await chrome.tabs.query({ active: true, currentWindow: true }))[0];

(async () => {
  const s = await chrome.storage.local.get(['apiBase', 'apiKey', 'enabled', 'modes', 'blacklist']);
  $('apiBase').value = s.apiBase || '';
  $('apiKey').value = s.apiKey || '';
  $('enabled').checked = s.enabled !== false;
  $('blacklist').value = (s.blacklist || []).join('\n');
  const modes = s.modes || {};
  $('typeList').innerHTML = TYPES.map(([k, label]) => `
    <label class="type"><span>${label}</span>
      <select data-type="${k}" aria-label="${label}">
        ${['auto', 'manual', 'off'].map((m) => `<option value="${m}" ${(modes[k] || 'auto') === m ? 'selected' : ''}>${m[0].toUpperCase() + m.slice(1)}</option>`).join('')}
      </select>
    </label>`).join('');
  document.querySelectorAll('select[data-type]').forEach((sel) => sel.addEventListener('change', async () => {
    const cur = (await chrome.storage.local.get('modes')).modes || {};
    cur[sel.dataset.type] = sel.value;
    chrome.storage.local.set({ modes: cur });
  }));
  if (s.apiBase && s.apiKey) showBalance();
})();

$('enabled').addEventListener('change', () => chrome.storage.local.set({ enabled: $('enabled').checked }));

$('blacklist').addEventListener('change', () => {
  const list = $('blacklist').value.split(/\s+/).map((x) => x.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '')).filter(Boolean);
  chrome.storage.local.set({ blacklist: [...new Set(list)] });
});

$('form').addEventListener('submit', async (e) => {
  e.preventDefault();
  $('save').disabled = true;
  status('Checking…');
  await chrome.storage.local.set({ apiBase: $('apiBase').value.trim(), apiKey: $('apiKey').value.trim() });
  const r = await showBalance();
  status(r.error ? r.error : 'Connected.', r.error ? 'err' : 'ok');
  $('save').disabled = false;
});

$('scan').addEventListener('click', async () => {
  const tab = await activeTab();
  if (!tab?.id) return status('Open a web page first.', 'err');
  chrome.tabs.sendMessage(tab.id, { type: 'scan' }, () => { void chrome.runtime.lastError; });
  status('Looking for a captcha. If one is found it is solved in a few seconds.', 'ok');
  setTimeout(showBalance, 9000);
});

$('pick').addEventListener('click', async () => {
  const tab = await activeTab();
  if (!tab?.id) return status('Open a web page first.', 'err');
  chrome.tabs.sendMessage(tab.id, { type: 'start-picker' }, { frameId: 0 }, (res) => {
    if (chrome.runtime.lastError || !res) return status('Reload the page, then try again.', 'err');
    window.close(); // let the person click on the page
  });
});

$('forget').addEventListener('click', async () => {
  const tab = await activeTab();
  if (!tab?.id) return;
  chrome.tabs.sendMessage(tab.id, { type: 'forget-ocr' }, { frameId: 0 }, () => { void chrome.runtime.lastError; status('Forgotten for this site.', 'ok'); });
});
