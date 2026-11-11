// Calls the Solvr backend on behalf of one Telegram user. The bot never sees upstream keys.
export class BackendError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function makeApi({ baseUrl, botSecret, fetchImpl = globalThis.fetch }) {
  const call = async (telegramId, method, path, body) => {
    const res = await fetchImpl(`${baseUrl.replace(/\/$/, '')}${path}`, {
      method,
      headers: { 'Content-Type': 'application/json', 'X-Bot-Secret': botSecret, 'X-Telegram-Id': String(telegramId) },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(130_000), // token solves can take a while
    });
    let data = null;
    try { data = await res.json(); } catch { /* no body */ }
    if (!res.ok) throw new BackendError(res.status, data?.error?.code, data?.error?.message || `Request failed (${res.status})`);
    return data;
  };
  return {
    balance: (id) => call(id, 'GET', '/v1/balance'),
    options: (id) => call(id, 'GET', '/v1/options'),
    rotateKey: (id) => call(id, 'POST', '/v1/keys/rotate', {}),
    createTopup: (id, body) => call(id, 'POST', '/v1/topups', body),
    topupStatus: (id, invoiceId) => call(id, 'GET', `/v1/topups/${invoiceId}`),
    solveOcr: (id, base64) => call(id, 'POST', '/v1/solve', { type: 'ocr', queries: [base64] }),
  };
}
